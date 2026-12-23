import { Injectable, signal } from '@angular/core';

// API File System Access (Chrome y Edge), aún sin tipos completos en TypeScript
type CarpetaConPermisos = FileSystemDirectoryHandle & {
  queryPermission(opciones: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(opciones: { mode: 'readwrite' }): Promise<PermissionState>;
};
type VentanaConSelector = Window & {
  showDirectoryPicker?: (opciones: { id: string; mode: 'readwrite' }) => Promise<CarpetaConPermisos>;
};

const BD = 'autogestion-archivos';
const ALMACEN = 'carpetas';
const CLAVE = 'garantias-expedientes';

/**
 * Guarda archivos en la carpeta que elija el usuario, y la recuerda en este navegador.
 * Si no hay carpeta elegida o el navegador no lo permite, usa la descarga normal.
 */
@Injectable({ providedIn: 'root' })
export class CarpetaDestinoService {
  readonly compatible = 'showDirectoryPicker' in window;
  readonly nombre = signal<string | null>(null);

  private carpeta: CarpetaConPermisos | null = null;

  constructor() {
    if (this.compatible) void this.recuperar();
  }

  /** Abre el selector. Devuelve false si el usuario lo cancela. */
  async elegir(): Promise<boolean> {
    try {
      const carpeta = await (window as VentanaConSelector).showDirectoryPicker!({
        id: CLAVE,
        mode: 'readwrite'
      });
      this.carpeta = carpeta;
      this.nombre.set(carpeta.name);
      await this.conAlmacen('readwrite', almacen => almacen.put(carpeta, CLAVE)).catch(() => {
        // Sin IndexedDB funciona igual, pero habrá que volver a elegirla al recargar
      });
      return true;
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return false;
      throw err;
    }
  }

  /**
   * Comprueba el permiso de escritura, pidiéndolo si hace falta. Debe llamarse
   * directamente desde un clic: el navegador no permite pedirlo después.
   */
  async pedirPermiso(): Promise<boolean> {
    if (!this.carpeta) return false;
    const modo = { mode: 'readwrite' } as const;
    if ((await this.carpeta.queryPermission(modo)) === 'granted') return true;
    return (await this.carpeta.requestPermission(modo)) === 'granted';
  }

  async guardarEnCarpeta(nombre: string, contenido: Blob): Promise<void> {
    if (!this.carpeta) throw new Error('No hay carpeta de destino elegida');
    const archivo = await this.carpeta.getFileHandle(nombre, { create: true });
    const escritura = await archivo.createWritable();
    await escritura.write(contenido);
    await escritura.close();
  }

  descargar(nombre: string, contenido: Blob): void {
    const url = URL.createObjectURL(contenido);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  private async recuperar(): Promise<void> {
    try {
      const guardada = await this.conAlmacen<CarpetaConPermisos | undefined>('readonly', almacen =>
        almacen.get(CLAVE)
      );
      if (guardada && !this.carpeta) {
        this.carpeta = guardada;
        this.nombre.set(guardada.name);
      }
    } catch {
      // Se podrá elegir de nuevo
    }
  }

  private conAlmacen<T>(
    modo: IDBTransactionMode,
    accion: (almacen: IDBObjectStore) => IDBRequest
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const apertura = indexedDB.open(BD, 1);
      apertura.onupgradeneeded = () => apertura.result.createObjectStore(ALMACEN);
      apertura.onerror = () => reject(apertura.error);
      apertura.onsuccess = () => {
        const bd = apertura.result;
        const transaccion = bd.transaction(ALMACEN, modo);
        const peticion = accion(transaccion.objectStore(ALMACEN));
        transaccion.oncomplete = () => {
          bd.close();
          resolve(peticion.result as T);
        };
        transaccion.onerror = transaccion.onabort = () => {
          bd.close();
          reject(transaccion.error);
        };
      };
    });
  }
}
