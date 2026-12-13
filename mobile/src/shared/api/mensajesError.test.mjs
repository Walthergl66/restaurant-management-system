import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const codigo = ts.transpileModule(readFileSync(new URL('./mensajesError.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const m = await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`);

const error = (status, message, extra = {}) => ({ status, type: 'urn:problem:restaurante:x', message, ...extra });

test('el aviso técnico de token JWT se muestra como sesión expirada', () => {
  const e = error(401, 'Autenticación requerida: envía un token JWT válido', { type: 'urn:problem:restaurante:no-autenticado' });
  assert.equal(m.mensajeAmigable(e), m.MENSAJE_SESION_EXPIRADA);
  assert.equal(m.mensajeAmigable(error(401, 'Token de refresco inválido')), m.MENSAJE_SESION_EXPIRADA);
});

test('las credenciales incorrectas conservan el texto del servidor aunque el tipo sea no-autenticado', () => {
  assert.equal(m.mensajeAmigable(error(401, 'Usuario o contraseña incorrectos')), 'Usuario o contraseña incorrectos');
  const e = error(401, 'Usuario o contraseña incorrectos', { type: 'urn:problem:restaurante:no-autenticado' });
  assert.equal(m.mensajeAmigable(e), 'Usuario o contraseña incorrectos');
});

test('sin conexión, errores del servidor y límite de intentos', () => {
  assert.equal(m.mensajeAmigable(error(0, 'Sin conexión')), m.MENSAJE_SIN_CONEXION);
  assert.equal(m.mensajeAmigable(error(500, 'NullPointerException en X')), m.MENSAJE_SERVIDOR);
  assert.equal(m.mensajeAmigable(error(429, 'Too Many Requests')), m.MENSAJE_DEMASIADOS_INTENTOS);
});

test('un 403 genérico no expone "Forbidden"', () => {
  assert.equal(m.mensajeAmigable(error(403, 'Forbidden')), m.MENSAJE_SIN_PERMISO);
  assert.equal(m.mensajeAmigable(error(403, 'Tu cuenta está desactivada. Contacta a un administrador.')), 'Tu cuenta está desactivada. Contacta a un administrador.');
});

test('validación: primer mensaje de campo; texto técnico de 400 se reemplaza', () => {
  assert.equal(m.mensajeAmigable(error(400, 'Bad Request', { fieldErrors: { celular: 'El celular debe tener 10 dígitos' } })), 'El celular debe tener 10 dígitos');
  assert.equal(m.mensajeAmigable(error(400, 'Error HTTP 400')), m.MENSAJE_DATOS_INVALIDOS);
  assert.equal(m.mensajeAmigable(error(409, 'Ya existe un usuario con el nombre \'ana\'')), 'Ya existe un usuario con el nombre \'ana\'');
});
