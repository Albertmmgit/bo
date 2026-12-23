import { AuthUser } from '../../core/services/auth.service';

/** Datos para pintar el avatar del usuario conectado. */
export function datosAvatar(user: Pick<AuthUser, 'id' | 'nombre' | 'avatarColor'> | null) {
  if (!user) return { id: 'anon', nombre: 'Usuario', iniciales: 'U', color: '#0071E3' };

  const partes = user.nombre.trim().split(/\s+/);
  const iniciales = partes.length >= 2 ? partes[0][0] + partes[1][0] : user.nombre.slice(0, 2);
  return {
    id: user.id,
    nombre: user.nombre,
    iniciales: iniciales.toUpperCase(),
    color: user.avatarColor || '#0071E3'
  };
}
