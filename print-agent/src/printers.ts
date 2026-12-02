import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DestinoImpresora } from './config.ts';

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

/** Windows RAW vía PowerShell + winspool.drv. Sin verificar con hardware. */
export function impresoraUsb(nombre: string): Impresora {
  return {
    async imprimir(bytes) {
      const dir = await mkdtemp(join(tmpdir(), 'print-agent-'));
      try {
        const ruta = join(dir, 'raw.ps1');
        await writeFile(ruta, SCRIPT_RAW, 'utf8');
        await new Promise<void>((resolve, reject) => {
          const ps = spawn('powershell.exe', argumentosPowerShell(ruta, nombre), { windowsHide: true });
          let stderr = '';
          ps.stderr.on('data', (d) => (stderr += d));
          ps.on('error', reject);
          ps.on('close', (codigo) =>
            codigo === 0 ? resolve() : reject(new Error(`PowerShell terminó con código ${codigo}: ${stderr.trim()}`)),
          );
          ps.stdin.end(Buffer.from(bytes).toString('base64'));
        });
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}

/** Puerto serie (COMx) con `serialport`. Sin verificar con hardware. */
export function impresoraCom(puerto: string): Impresora {
  return {
    async imprimir(bytes) {
      const { SerialPort } = await import('serialport');
      const sp = new SerialPort({ path: puerto, baudRate: 9600, autoOpen: false });
      const enCallback = (accion: (cb: (e?: Error | null) => void) => void) =>
        new Promise<void>((resolve, reject) => accion((e) => (e ? reject(e) : resolve())));
      await enCallback((cb) => sp.open(cb));
      try {
        await enCallback((cb) => sp.write(Buffer.from(bytes), (e) => cb(e)));
        await enCallback((cb) => sp.drain(cb));
      } finally {
        if (sp.isOpen) await enCallback((cb) => sp.close(cb));
      }
    },
  };
}

export function crearImpresoras(areas: Record<string, DestinoImpresora>): Record<string, Impresora> {
  return Object.fromEntries(
    Object.entries(areas).map(([area, d]) => [area, d.tipo === 'usb' ? impresoraUsb(d.valor) : impresoraCom(d.valor)]),
  );
}
