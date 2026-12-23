export const ROLES = ['Administrador general', 'Administrador de sección', 'Usuario de sección'] as const;
export type RolUsuario = (typeof ROLES)[number];

export type Seccion = 'renting' | 'carroceria' | 'garantias';

export const SECCIONES: { id: Seccion; nombre: string; ruta: string }[] = [
  { id: 'renting', nombre: 'Rentings', ruta: '/rentings' },
  { id: 'carroceria', nombre: 'Carrocería', ruta: '/carroceria' },
  { id: 'garantias', nombre: 'Garantías', ruta: '/garantias' }
];
