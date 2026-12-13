/** Objeto con solo algunos campos, también en los objetos y listas anidados. */
export type Parcial<T> = T extends (infer U)[]
  ? Parcial<U>[]
  : T extends object
    ? { [K in keyof T]?: Parcial<T[K]> }
    : T;

/**
 * Datos de prueba: los tests solo rellenan los campos que importan al caso. El tipo
 * sigue comprobando que esos campos existan y tengan el tipo correcto.
 */
export const parcial = <T>(campos: Parcial<T>): T => campos as T;
