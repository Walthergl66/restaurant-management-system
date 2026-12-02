import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DestinoImpresora } from './config.ts';
import { conTimeout } from './tiempo.ts';

export interface Impresora {
  imprimir(bytes: Uint8Array): Promise<void>;
}

// SIN VERIFICAR CON HARDWARE: las salidas USB y COM de este archivo no se han probado con una
// impresora real (la POS58C3 aún no está instalada en Windows). El spike de la Tarea 1 las confirmará.

/** Script fijo (nunca se le interpola nada): recibe el nombre por parámetro y los bytes en base64 por stdin. */
export const SCRIPT_RAW = `param([Parameter(Mandatory=$true)][string]$Impresora)
$ErrorActionPreference = 'Stop'
$bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class RawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool OpenPrinter(string name, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] public static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr h, byte[] b, int count, out int written);
  public static void Send(string name, byte[] data) {
    IntPtr h;
    if (!OpenPrinter(name, out h, IntPtr.Zero)) throw new Exception("No se pudo abrir la impresora '" + name + "' (error " + Marshal.GetLastWin32Error() + ")");
    try {
      var di = new DOCINFO { pDocName = "Comanda", pDataType = "RAW" };
      if (!StartDocPrinter(h, 1, di)) throw new Exception("StartDocPrinter fallo (error " + Marshal.GetLastWin32Error() + ")");
      try {
        StartPagePrinter(h);
        int w;
        if (!WritePrinter(h, data, data.Length, out w) || w != data.Length) throw new Exception("WritePrinter fallo (error " + Marshal.GetLastWin32Error() + ")");
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@
[RawPrinter]::Send($Impresora, $bytes)
`;

/** Argumentos de powershell.exe: el nombre de la impresora viaja como argumento, no dentro del script. */
export function argumentosPowerShell(rutaScript: string, nombreImpresora: string): string[] {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', rutaScript, '-Impresora', nombreImpresora];
}

/** Lo mínimo que se usa de un proceso hijo (permite inyectar un doble en las pruebas). */
export type SpawnFn = (cmd: string, args: string[], opts: { windowsHide: boolean }) => ChildProcessLike;
export interface ChildProcessLike {
  stdin: { end(datos: string): void; on(ev: 'error', f: (e: Error) => void): unknown };
  stderr: { on(ev: 'data', f: (d: unknown) => void): unknown };
  on(ev: 'error', f: (e: Error) => void): unknown;
  on(ev: 'close', f: (codigo: number | null) => void): unknown;
  kill(): unknown;
}

/**
 * Ejecuta PowerShell con los bytes por stdin. Cualquier fallo (no arranca, stdin roto, código distinto
 * de 0, tiempo agotado) rechaza la promesa; nunca lanza una excepción sin capturar.
 */
export function ejecutarPowerShell(
  lanzar: SpawnFn, rutaScript: string, nombre: string, base64: string, timeoutMs: number,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let ps: ChildProcessLike | undefined;
    let terminado = false;
    const terminar = (error?: Error) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(temporizador);
      if (error) {
        try { ps?.kill(); } catch { /* ya terminó */ }
        reject(error);
      } else resolve();
    };
    const temporizador = setTimeout(
      () => terminar(new Error(`PowerShell no terminó en ${timeoutMs} ms; se canceló`)), timeoutMs);
    try {
      ps = lanzar('powershell.exe', argumentosPowerShell(rutaScript, nombre), { windowsHide: true });
      let stderr = '';
      ps.stderr.on('data', (d) => (stderr += String(d)));
      ps.on('error', (e) => terminar(e));
      ps.stdin.on('error', (e) => terminar(new Error(`No se pudo escribir en PowerShell: ${e.message}`)));
      ps.on('close', (codigo) =>
        terminar(codigo === 0 ? undefined : new Error(`PowerShell terminó con código ${codigo}: ${stderr.trim()}`)));
      ps.stdin.end(base64);
    } catch (e) {
      terminar(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

/** Windows RAW vía PowerShell + winspool.drv. Sin verificar con hardware. */
export function impresoraUsb(nombre: string, timeoutMs = 15_000, lanzar: SpawnFn = spawn as unknown as SpawnFn): Impresora {
  return {
    async imprimir(bytes) {
      const dir = await mkdtemp(join(tmpdir(), 'print-agent-'));
      try {
        const ruta = join(dir, 'raw.ps1');
        await writeFile(ruta, SCRIPT_RAW, 'utf8');
        await ejecutarPowerShell(lanzar, ruta, nombre, Buffer.from(bytes).toString('base64'), timeoutMs);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}

/** Lo mínimo que se usa de un puerto serie (permite inyectar un doble en las pruebas). */
export interface PuertoLike {
  isOpen: boolean;
  open(cb: (e?: Error | null) => void): unknown;
  write(datos: Buffer, cb: (e?: Error | null) => void): unknown;
  drain(cb: (e?: Error | null) => void): unknown;
  close(cb: (e?: Error | null) => void): unknown;
  on(ev: 'error', f: (e: Error) => void): unknown;
}

export interface OpcionesCom {
  /** Fábrica del puerto (sin abrirlo). Por defecto, `serialport` a 9600 baudios. */
  abrirPuerto?: (ruta: string) => Promise<PuertoLike> | PuertoLike;
  log?: (mensaje: string) => void;
}

async function puertoSerialport(ruta: string): Promise<PuertoLike> {
  const { SerialPort } = await import('serialport');
  return new SerialPort({ path: ruta, baudRate: 9600, autoOpen: false }) as unknown as PuertoLike;
}

/**
 * Puerto serie (COMx) con `serialport`. Sin verificar con hardware.
 * Límites de un timeout: `conTimeout` no cancela el trabajo en vuelo. Si el `open` termina tarde, el puerto
 * se cierra y no se escribe; pero un `write` que ya empezó no se puede cancelar y puede sacar el ticket
 * (el reintento posterior lo duplicaría; ver "Entrega al menos una vez y duplicados").
 */
export function impresoraCom(puerto: string, timeoutMs = 15_000, opciones: OpcionesCom = {}): Impresora {
  const abrir = opciones.abrirPuerto ?? puertoSerialport;
  const log = opciones.log ?? ((m: string) => console.error(m));
  const enCallback = (accion: (cb: (e?: Error | null) => void) => void) =>
    new Promise<void>((resolve, reject) => accion((e) => (e ? reject(e) : resolve())));
  return {
    async imprimir(bytes) {
      const sp = await abrir(puerto);
      // Un `error` espontáneo (p. ej. dispositivo desconectado) no debe cerrar el agente.
      sp.on('error', (e) => log(`Puerto ${puerto}: ${e.message}`));
      let abandonado = false;
      try {
        await conTimeout(
          (async () => {
            await enCallback((cb) => sp.open(cb));
            if (abandonado) { // el open terminó tarde: se cierra de inmediato y no se escribe
              await enCallback((cb) => sp.close(cb)).catch(() => {});
              return;
            }
            await enCallback((cb) => sp.write(Buffer.from(bytes), (e) => cb(e)));
            await enCallback((cb) => sp.drain(cb));
          })(),
          timeoutMs,
          `El puerto ${puerto} no respondió en ${timeoutMs} ms`,
        );
      } finally {
        abandonado = true;
        if (sp.isOpen) await enCallback((cb) => sp.close(cb)).catch(() => {});
      }
    },
  };
}

export function crearImpresoras(
  areas: Record<string, DestinoImpresora>, timeoutMs = 15_000, log?: (mensaje: string) => void,
): Record<string, Impresora> {
  return Object.fromEntries(
    Object.entries(areas).map(([area, d]) => [
      area, d.tipo === 'usb' ? impresoraUsb(d.valor, timeoutMs) : impresoraCom(d.valor, timeoutMs, { log }),
    ]),
  );
}
