import {
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
  ViewChild,
  NgZone,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as THREE from 'three';

export interface Donut3dItem {
  key: string;
  label: string;
  count: number;
  color: string;
  pct: number;
}

interface SliceMeshMeta {
  mesh: THREE.Group | THREE.Mesh;
  item: Donut3dItem;
  defaultPosition: THREE.Vector3;
  midAngle: number;
  targetExplode: number;
  currentExplode: number;
}

@Component({
  selector: 'app-garantias-donut3d',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './garantias-donut3d.component.html',
  styleUrl: './garantias-donut3d.component.scss'
})
export class GarantiasDonut3dComponent implements OnInit, OnChanges, OnDestroy {
  private ngZone = inject(NgZone);

  @ViewChild('canvasContainer', { static: true })
  canvasContainer!: ElementRef<HTMLDivElement>;

  @Input() items: Donut3dItem[] = [];
  @Input() totalCount: number = 0;
  @Input() tasaAprobadas: number = 0;

  // Tooltip interactivo
  hoveredItem: Donut3dItem | null = null;
  tooltipPos = { x: 0, y: 0 };
  hasInteracted: boolean = false;

  // Variables de Three.js
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private donutGroup!: THREE.Group;
  private animationFrameId: number | null = null;
  private sliceMeshes: SliceMeshMeta[] = [];
  private resizeObserver: ResizeObserver | null = null;

  // Control orbital con ratón / táctil
  private isPointerDown: boolean = false;
  private previousPointerPos = { x: 0, y: 0 };
  private targetRotation = { x: 0.65, y: -0.35 };
  private currentRotation = { x: 0.65, y: -0.35 };
  private cameraDistance: number = 185;
  private targetCameraDistance: number = 185;

  // Raycaster para hover
  private raycaster = new THREE.Raycaster();
  private pointerCoords = new THREE.Vector2(-999, -999);

  ngOnInit(): void {
    this.initThree();
    this.rebuildDonutGeometry();
    this.startAnimationLoop();
    this.setupResizeObserver();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['items'] || changes['totalCount']) && this.donutGroup) {
      this.rebuildDonutGeometry();
    }
  }

  ngOnDestroy(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    this.disposeThree();
  }

  // ─── Inicialización de Three.js ──────────────────────────────────────────
  private initThree(): void {
    const container = this.canvasContainer.nativeElement;
    const width = container.clientWidth || 340;
    const height = container.clientHeight || 280;

    // 1. Escena
    this.scene = new THREE.Scene();

    // 2. Cámara
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    this.camera.position.set(0, 0, this.cameraDistance);

    // 3. Renderer WebGL con antialias y fondo transparente
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    // 4. Grupo raíz del Donut
    this.donutGroup = new THREE.Group();
    this.donutGroup.rotation.x = this.currentRotation.x;
    this.donutGroup.rotation.y = this.currentRotation.y;
    this.scene.add(this.donutGroup);

    // 5. Iluminación cinemática de alta definición para toroide brillante
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.1);
    this.scene.add(ambientLight);

    // Luz principal frontal superior (destellos y relieve)
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(70, 90, 110);
    this.scene.add(keyLight);

    // Luz de relleno púrpura (ambiente dark mode)
    const fillLight = new THREE.DirectionalLight(0xa78bfa, 1.2);
    fillLight.position.set(-80, -50, 70);
    this.scene.add(fillLight);

    // Luz de contra-borde (Rim light)
    const rimLight = new THREE.DirectionalLight(0x7c3aed, 1.6);
    rimLight.position.set(0, -90, -80);
    this.scene.add(rimLight);

    // Luz puntual para brillo especular de glaseado
    const pointLight = new THREE.PointLight(0xffffff, 1.4, 350);
    pointLight.position.set(0, 80, 80);
    this.scene.add(pointLight);

    // 6. Listeners de interacción con ratón y touch
    this.setupInteractionListeners(container);
  }

  // ─── Geometría Toroidal Real de Donut (Torus 3D con tapas) ────────────────
  private rebuildDonutGeometry(): void {
    if (!this.donutGroup) return;

    // Limpiar mallas anteriores
    while (this.donutGroup.children.length > 0) {
      const obj = this.donutGroup.children[0];
      this.disposeObject(obj);
      this.donutGroup.remove(obj);
    }
    this.sliceMeshes = [];

    // Proporciones de un donut real gordito y con agujero abierto
    const R = 48; // Radio mayor (distancia del centro al centro del tubo)
    const r = 18; // Radio del tubo (grosor redondeado del donut: 36px)
    const total = this.totalCount;

    // Si no hay datos, mostramos un donut completo gris neutro
    if (total === 0 || !this.items.length) {
      const emptyGeom = new THREE.TorusGeometry(R, r, 30, 64);
      const emptyMat = new THREE.MeshStandardMaterial({
        color: 0x222648,
        roughness: 0.5,
        metalness: 0.1
      });
      const emptyMesh = new THREE.Mesh(emptyGeom, emptyMat);
      this.donutGroup.add(emptyMesh);
      return;
    }

    const activeItems = this.items.filter(it => it.count > 0);

    // Si solo hay 1 categoría activa (100%), toroide continuo completo
    if (activeItems.length === 1) {
      const single = activeItems[0];
      const fullGeom = new THREE.TorusGeometry(R, r, 32, 72);
      const fullMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(single.color),
        roughness: 0.18,
        metalness: 0.1,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        reflectivity: 0.7
      });
      const fullMesh = new THREE.Mesh(fullGeom, fullMat);
      fullMesh.castShadow = true;
      this.donutGroup.add(fullMesh);
      this.sliceMeshes.push({
        mesh: fullMesh,
        item: single,
        defaultPosition: fullMesh.position.clone(),
        midAngle: 0,
        targetExplode: 0,
        currentExplode: 0
      });
      return;
    }

    // Múltiples rodajas de donut con separación estética (gap)
    const gapAngle = 0.055; // Separación sutil entre sectores
    const totalGaps = activeItems.length * gapAngle;
    const availableAngle = Math.PI * 2 - totalGaps;

    let currentAngle = Math.PI / 2; // Empezar arriba (12 en punto)

    activeItems.forEach(item => {
      const sliceAngle = (item.count / total) * availableAngle;
      const midAngle = currentAngle + sliceAngle / 2;

      // Crear grupo para la rodaja (toroide + tapas circulares)
      const sliceGroup = new THREE.Group();

      // 1. Sector toroidal curvado (superficie del donut)
      const torusGeom = new THREE.TorusGeometry(
        R,
        r,
        30, // radialSegments (suavidad del contorno del tubo)
        Math.max(16, Math.round(52 * (sliceAngle / (Math.PI * 2)))), // tubularSegments
        sliceAngle
      );

      // Material brillante tipo glaseado de donut (MeshPhysicalMaterial)
      const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(item.color),
        roughness: 0.18,
        metalness: 0.1,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        reflectivity: 0.75
      });

      const torusMesh = new THREE.Mesh(torusGeom, material);
      torusMesh.castShadow = true;
      torusMesh.receiveShadow = true;
      sliceGroup.add(torusMesh);

      // 2. Tapa inicial del tubo (círculo en ángulo 0)
      const startCapGeom = new THREE.CircleGeometry(r, 26);
      startCapGeom.rotateX(-Math.PI / 2);
      startCapGeom.translate(R, 0, 0);
      const startCapMesh = new THREE.Mesh(startCapGeom, material);
      startCapMesh.castShadow = true;
      sliceGroup.add(startCapMesh);

      // 3. Tapa final del tubo (círculo en ángulo sliceAngle)
      const endCapGeom = new THREE.CircleGeometry(r, 26);
      endCapGeom.rotateX(Math.PI / 2);
      endCapGeom.rotateZ(sliceAngle);
      endCapGeom.translate(R * Math.cos(sliceAngle), R * Math.sin(sliceAngle), 0);
      const endCapMesh = new THREE.Mesh(endCapGeom, material);
      endCapMesh.castShadow = true;
      sliceGroup.add(endCapMesh);

      // Rotar la rodaja completa al ángulo correspondiente
      sliceGroup.rotation.z = currentAngle;

      this.donutGroup.add(sliceGroup);

      this.sliceMeshes.push({
        mesh: sliceGroup,
        item,
        defaultPosition: sliceGroup.position.clone(),
        midAngle,
        targetExplode: 0,
        currentExplode: 0
      });

      currentAngle += sliceAngle + gapAngle;
    });

    // Agregar disco de sombra en el suelo debajo del donut (sin tapar el agujero)
    const shadowGeom = new THREE.RingGeometry(R - r - 4, R + r + 8, 48);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide
    });
    const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat);
    shadowMesh.position.z = -r - 12;
    this.donutGroup.add(shadowMesh);
  }

  // ─── Interacción con Ratón / Táctil ───────────────────────────────────────
  private setupInteractionListeners(container: HTMLElement): void {
    const onPointerDown = (e: PointerEvent) => {
      this.isPointerDown = true;
      this.hasInteracted = true;
      this.previousPointerPos = { x: e.clientX, y: e.clientY };
      container.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Coordenadas normalizadas para Raycasting (-1 a +1)
      this.pointerCoords.x = (mouseX / rect.width) * 2 - 1;
      this.pointerCoords.y = -(mouseY / rect.height) * 2 + 1;
      this.tooltipPos = { x: mouseX + 12, y: mouseY - 28 };

      if (this.isPointerDown) {
        const deltaX = e.clientX - this.previousPointerPos.x;
        const deltaY = e.clientY - this.previousPointerPos.y;

        this.targetRotation.y += deltaX * 0.012;
        this.targetRotation.x += deltaY * 0.012;

        const maxPitch = Math.PI / 2 - 0.12;
        this.targetRotation.x = Math.max(-maxPitch, Math.min(maxPitch, this.targetRotation.x));

        this.previousPointerPos = { x: e.clientX, y: e.clientY };
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.isPointerDown = false;
      try {
        container.releasePointerCapture(e.pointerId);
      } catch {}
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.hasInteracted = true;
      this.targetCameraDistance += e.deltaY * 0.12;
      this.targetCameraDistance = Math.max(120, Math.min(270, this.targetCameraDistance));
    };

    const onDblClick = () => {
      this.resetView();
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('dblclick', onDblClick);
  }

  // ─── Bucle de Animación a 60 FPS ──────────────────────────────────────────
  private startAnimationLoop(): void {
    this.ngZone.runOutsideAngular(() => {
      const animate = () => {
        this.animationFrameId = requestAnimationFrame(animate);

        // 1. Auto-rotación sutil cuando no se interactúa
        if (!this.isPointerDown) {
          this.targetRotation.y += 0.0028;
        }

        // 2. Interpolación suave de rotación (inercia elástica)
        this.currentRotation.x += (this.targetRotation.x - this.currentRotation.x) * 0.09;
        this.currentRotation.y += (this.targetRotation.y - this.currentRotation.y) * 0.09;

        if (this.donutGroup) {
          this.donutGroup.rotation.x = this.currentRotation.x;
          this.donutGroup.rotation.y = this.currentRotation.y;
        }

        // 3. Interpolación de Zoom
        this.cameraDistance += (this.targetCameraDistance - this.cameraDistance) * 0.1;
        this.camera.position.z = this.cameraDistance;

        // 4. Raycasting para detectar rodaja bajo el cursor (Hover)
        this.checkRaycastHover();

        // 5. Animación de separación radial al pasar el cursor (Explosion hover)
        this.sliceMeshes.forEach(meta => {
          meta.currentExplode += (meta.targetExplode - meta.currentExplode) * 0.16;
          meta.mesh.position.x = Math.cos(meta.midAngle) * meta.currentExplode;
          meta.mesh.position.y = Math.sin(meta.midAngle) * meta.currentExplode;
          meta.mesh.position.z = meta.currentExplode * 0.4;
        });

        // 6. Renderizar escena
        this.renderer.render(this.scene, this.camera);
      };

      animate();
    });
  }

  // ─── Raycast Hover ────────────────────────────────────────────────────────
  private checkRaycastHover(): void {
    if (!this.donutGroup || this.pointerCoords.x === -999) return;

    this.raycaster.setFromCamera(this.pointerCoords, this.camera);
    const intersects = this.raycaster.intersectObjects(this.donutGroup.children, true);

    let foundItem: Donut3dItem | null = null;

    this.sliceMeshes.forEach(meta => {
      meta.targetExplode = 0;
    });

    if (intersects.length > 0) {
      const hitObj = intersects[0].object;
      const hitParent = hitObj.parent;
      const match = this.sliceMeshes.find(m => m.mesh === hitParent || m.mesh === hitObj);
      if (match) {
        match.targetExplode = 7.5; // Separar 7.5px hacia afuera
        foundItem = match.item;
      }
    }

    if (this.hoveredItem !== foundItem) {
      this.ngZone.run(() => {
        this.hoveredItem = foundItem;
      });
    }
  }

  // ─── Reset de Perspectiva ─────────────────────────────────────────────────
  resetView(): void {
    this.targetRotation = { x: 0.65, y: -0.35 };
    this.targetCameraDistance = 185;
  }

  // ─── Responsive Resize ────────────────────────────────────────────────────
  private setupResizeObserver(): void {
    const container = this.canvasContainer.nativeElement;
    this.resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          this.camera.aspect = width / height;
          this.camera.updateProjectionMatrix();
          this.renderer.setSize(width, height);
        }
      }
    });
    this.resizeObserver.observe(container);
  }

  private disposeObject(obj: any): void {
    if (obj.children) {
      while (obj.children.length > 0) {
        this.disposeObject(obj.children[0]);
        obj.remove(obj.children[0]);
      }
    }
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m: any) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  }

  private disposeThree(): void {
    if (this.donutGroup) {
      while (this.donutGroup.children.length > 0) {
        const obj = this.donutGroup.children[0];
        this.disposeObject(obj);
        this.donutGroup.remove(obj);
      }
    }
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
  }
}
