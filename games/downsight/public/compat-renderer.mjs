import * as THREE from './vendor/three.module.js';

// A deliberately lower-detail Canvas renderer for browsers with WebGL disabled.
// It projects the live scene, including the actual firearm meshes and moving
// mechanisms; it does not replace gameplay with a still image or a second world.
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const srgb = n => n <= .0031308 ? n * 12.92 : 1.055 * Math.pow(Math.max(0, n), 1 / 2.4) - .055;
const css = (r, g, b, a = 1) => `rgba(${Math.round(clamp(r, 0, 1) * 255)},${Math.round(clamp(g, 0, 1) * 255)},${Math.round(clamp(b, 0, 1) * 255)},${clamp(a, 0, 1)})`;
const FLAT_WOOD = {
  'DownSight/wood': [153 / 255, 98 / 255, 60 / 255],
  'DownSight/lightwood': [182 / 255, 137 / 255, 80 / 255],
  'DownSight/walnut': [113 / 255, 80 / 255, 52 / 255],
};

export class CompatibilityRenderer {
  constructor({ canvas } = {}) {
    this.domElement = canvas || document.createElement('canvas');
    this.context = this.domElement.getContext('2d', { alpha: false });
    if (!this.context) throw new Error('A Canvas 2D context is required for compatibility mode.');
    this.isCompatibilityRenderer = true;
    this.shadowMap = { enabled: false, type: null };
    this.capabilities = { isWebGL2: false };
    this.autoClear = false; this.outputColorSpace = THREE.SRGBColorSpace;
    this.toneMappingExposure = 1;
    this.info = { autoReset: false, render: { calls: 0, triangles: 0 }, reset() { this.render.calls = 0; this.render.triangles = 0; } };
    this._overlay = false; this._pixelRatio = 1;
    this._geometry = new WeakMap(); this._textures = new WeakMap(); this._particles = new WeakMap();
    this._modelView = new THREE.Matrix4(); this._instance = new THREE.Matrix4(); this._world = new THREE.Matrix4();
    this._projectionView = new THREE.Matrix4(); this._frustum = new THREE.Frustum(); this._sphere = new THREE.Sphere();
    this._point = new THREE.Vector3(); this._direction = new THREE.Vector3();
    this._light = new THREE.Vector3(-.45, .72, .52).normalize();
    this._lightView = new THREE.Vector3();
    this._positions = new Float32Array(0); this._triangles = []; this._sprites = [];
    this.maxTriangles = 20000;
    this._pseudoContext = { RENDERER: 0x1f01, getExtension: () => null, getParameter: () => 'Canvas 2D compatibility renderer' };
  }
  setPixelRatio(value) { this._pixelRatio = clamp(Number(value) || 1, .25, 2); }
  getPixelRatio() { return this._pixelRatio; }
  setSize(width, height, updateStyle = true) {
    const wantedWidth = Math.max(1, Math.round(width * this._pixelRatio)), wantedHeight = Math.max(1, Math.round(height * this._pixelRatio));
    const scale = Math.min(1, Math.sqrt(460800 / (wantedWidth * wantedHeight)), 960 / wantedWidth);
    this.domElement.width = Math.max(1, Math.round(wantedWidth * scale));
    this.domElement.height = Math.max(1, Math.round(wantedHeight * scale));
    if (updateStyle) { this.domElement.style.width = `${width}px`; this.domElement.style.height = `${height}px`; }
    this.context.imageSmoothingEnabled = true;
  }
  getSize(target) { return target.set(this.domElement.width, this.domElement.height); }
  getDrawingBufferSize(target) { return target.set(this.domElement.width, this.domElement.height); }
  getContext() { return this._pseudoContext; }
  clear() {
    this._overlay = false; const ctx = this.context; ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.domElement.width, this.domElement.height);
  }
  clearDepth() { this._overlay = true; }
  dispose() { this._geometry = new WeakMap(); this._textures = new WeakMap(); this._particles = new WeakMap(); this._triangles.length = this._sprites.length = 0; }

  _geometryData(geometry) {
    let entry = this._geometry.get(geometry);
    const attr = geometry.attributes.position;
    if (!entry || entry.version !== attr.version || entry.count !== attr.count) {
      const position = new Float32Array(attr.count * 3);
      for (let i = 0; i < attr.count; i++) { position[i * 3] = attr.getX(i); position[i * 3 + 1] = attr.getY(i); position[i * 3 + 2] = attr.getZ(i); }
      const uvAttribute = geometry.attributes.uv, uv = uvAttribute ? new Float32Array(attr.count * 2) : null;
      if (uv) for (let i = 0; i < attr.count; i++) { uv[i * 2] = uvAttribute.getX(i); uv[i * 2 + 1] = uvAttribute.getY(i); }
      entry = { position, uv, indices: geometry.index?.array || null, version: attr.version, count: attr.count };
      this._geometry.set(geometry, entry);
    }
    return entry;
  }
  _textureData(texture) {
    if (!texture) return null;
    let entry = this._textures.get(texture);
    if (entry) return entry;
    const source = texture.image;
    if (!source) return null;
    let image = source;
    if (ArrayBuffer.isView(source.data) && source.width && source.height) {
      image = document.createElement('canvas'); image.width = source.width; image.height = source.height;
      const ctx = image.getContext('2d'), pixels = ctx.createImageData(source.width, source.height);
      if (source.data.length === pixels.data.length) pixels.data.set(source.data);
      else for (let i = 0; i < source.width * source.height; i++) { pixels.data[i * 4] = source.data[i * 3]; pixels.data[i * 4 + 1] = source.data[i * 3 + 1]; pixels.data[i * 4 + 2] = source.data[i * 3 + 2]; pixels.data[i * 4 + 3] = 255; }
      ctx.putImageData(pixels, 0, 0);
    }
    if (!image.width || !image.height) return null;
    entry = { image, repeat: texture.repeat, flipY: texture.flipY !== false };
    this._textures.set(texture, entry); return entry;
  }
  _background(camera) {
    const ctx = this.context, w = this.domElement.width, h = this.domElement.height;
    const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#597f91'); sky.addColorStop(.60, '#bac7c2'); sky.addColorStop(1, '#d3d0b8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    camera.getWorldDirection(this._direction); this._direction.y = 0;
    if (this._direction.lengthSq() < .001) this._direction.set(0, 0, -1); else this._direction.normalize();
    this._direction.transformDirection(camera.matrixWorldInverse);
    const horizon = clamp(h * .5 - this._direction.y / Math.max(.02, -this._direction.z) * camera.projectionMatrix.elements[5] * h * .5, -h, h * 2);
    if (horizon < h) {
      const earth = ctx.createLinearGradient(0, Math.max(0, horizon), 0, h); earth.addColorStop(0, '#8d9980'); earth.addColorStop(1, '#787c60');
      ctx.fillStyle = earth; ctx.fillRect(0, Math.max(0, horizon), w, h - Math.max(0, horizon));
    }
  }
  _clipNear(vertices, near) {
    const output = [];
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i], b = vertices[(i + 1) % vertices.length], aIn = a.z <= -near, bIn = b.z <= -near;
      if (aIn) output.push(a);
      if (aIn !== bIn) {
        const t = (-near - a.z) / (b.z - a.z);
        output.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: -near, u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t });
      }
    }
    return output;
  }
  _collectMesh(mesh, worldMatrix, camera, instanceColor = null) {
    const geometry = mesh.geometry; if (!geometry?.attributes.position || !mesh.material) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (materials.every(m => !m || !m.visible || m.opacity <= .002 || m.isShaderMaterial)) return;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    this._sphere.copy(geometry.boundingSphere).applyMatrix4(worldMatrix);
    if (!this._frustum.intersectsSphere(this._sphere)) return;
    // The enormous background ground is represented by the horizon fill. The
    // gravel lanes, floor, terrain, targets and all foreground geometry remain.
    if (!this._overlay && geometry.type === 'PlaneGeometry' && geometry.parameters?.width > 1000) return;
    const data = this._geometryData(geometry), count = data.count, p = data.position;
    if (this._positions.length < count * 3) this._positions = new Float32Array(count * 3);
    const transformed = this._positions;
    this._modelView.multiplyMatrices(camera.matrixWorldInverse, worldMatrix); const m = this._modelView.elements;
    for (let i = 0; i < count * 3; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      transformed[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      transformed[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      transformed[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    const indices = data.indices, total = indices ? indices.length : count, uv = data.uv, w = this.domElement.width, h = this.domElement.height;
    const px = camera.projectionMatrix.elements[0] * w * .5, py = camera.projectionMatrix.elements[5] * h * .5;
    const near = camera.near, far = camera.far, groups = geometry.groups;
    const textureSurface = !this._overlay && (geometry.type === 'PlaneGeometry' || geometry.type === 'CircleGeometry');
    const rangeTarget = !!mesh.userData.rangeTarget;
    let depthGroup = mesh; while (depthGroup && !depthGroup.userData.compatDepthGroup) depthGroup = depthGroup.parent;
    let anchoredDepth = null;
    if (depthGroup) { this._point.copy(depthGroup.userData.compatDepthAnchor || depthGroup.position).applyMatrix4(depthGroup.matrixWorld).applyMatrix4(camera.matrixWorldInverse); anchoredDepth = -this._point.z; }
    const prepared = materials.map(material => {
      if (!material) return null;
      const color = material.color || { r: .5, g: .5, b: .5 }, ic = instanceColor || [1, 1, 1];
      let flat = FLAT_WOOD[material.name];
      if (!flat && material.map && !this._overlay) {
        // Wood textures normally supply most of these materials' brown color.
        // Keep that palette without sampling/rendering their grain in Canvas.
        const hex = material.color?.getHexString();
        flat = hex === 'b8aa94' ? [.47, .37, .27] : hex === '7c756b' ? [.32, .26, .21] : hex === 'd5bf92' ? [.62, .48, .32] : null;
      }
      const source = material.map?.image, isCanvasMap = source && typeof source.getContext === 'function' && !ArrayBuffer.isView(source.data);
      return { r: flat ? flat[0] : srgb(color.r * ic[0]), g: flat ? flat[1] : srgb(color.g * ic[1]), b: flat ? flat[2] : srgb(color.b * ic[2]), tex: textureSurface && isCanvasMap ? this._textureData(material.map) : null };
    });
    const start = Math.max(0, geometry.drawRange.start || 0), limit = Math.min(total, start + (geometry.drawRange.count ?? Infinity));
    let groupIndex = 0;
    for (let j = start; j + 2 < limit && this._triangles.length < this.maxTriangles; j += 3) {
      let materialIndex = 0;
      if (materials.length > 1 && groups.length) { while (groupIndex < groups.length - 1 && j >= groups[groupIndex].start + groups[groupIndex].count) groupIndex++; materialIndex = groups[groupIndex].materialIndex; }
      const material = materials[materialIndex] || materials[0], base = prepared[materialIndex] || prepared[0];
      if (!material || material.visible === false || material.opacity <= .002) continue;
      const ai = indices ? indices[j] : j, bi = indices ? indices[j + 1] : j + 1, ci = indices ? indices[j + 2] : j + 2;
      const ax = transformed[ai * 3], ay = transformed[ai * 3 + 1], az = transformed[ai * 3 + 2], bx = transformed[bi * 3], by = transformed[bi * 3 + 1], bz = transformed[bi * 3 + 2], cx = transformed[ci * 3], cy = transformed[ci * 3 + 1], cz = transformed[ci * 3 + 2];
      if (az > -near && bz > -near && cz > -near || az < -far && bz < -far && cz < -far) continue;
      const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
      let nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
      const length = Math.hypot(nx, ny, nz); if (length < 1e-10) continue; nx /= length; ny /= length; nz /= length;
      const facing = nx * ax + ny * ay + nz * az;
      if (material.side === THREE.FrontSide && facing >= 0 || material.side === THREE.BackSide && facing <= 0) continue;
      if (facing > 0) { nx = -nx; ny = -ny; nz = -nz; }
      const light = material.isMeshBasicMaterial ? 1 : clamp(.56 + .45 * Math.max(0, nx * this._lightView.x + ny * this._lightView.y + nz * this._lightView.z) + (material.metalness || 0) * Math.pow(Math.max(0, nz), 8) * .13, .33, 1.15);
      const { r, g, b, tex } = base;
      const vertices = [
        { x: ax, y: ay, z: az, u: uv ? uv[ai * 2] : 0, v: uv ? uv[ai * 2 + 1] : 0 },
        { x: bx, y: by, z: bz, u: uv ? uv[bi * 2] : 0, v: uv ? uv[bi * 2 + 1] : 0 },
        { x: cx, y: cy, z: cz, u: uv ? uv[ci * 2] : 0, v: uv ? uv[ci * 2 + 1] : 0 }
      ];
      const clipped = az > -near || bz > -near || cz > -near ? this._clipNear(vertices, near) : vertices;
      if (clipped.length < 3) continue;
      for (let k = 1; k < clipped.length - 1; k++) {
        const a = clipped[0], bb = clipped[k], c = clipped[k + 1];
        const x0 = w * .5 + a.x / -a.z * px, y0 = h * .5 - a.y / -a.z * py, x1 = w * .5 + bb.x / -bb.z * px, y1 = h * .5 - bb.y / -bb.z * py, x2 = w * .5 + c.x / -c.z * px, y2 = h * .5 - c.y / -c.z * py;
        if (Math.max(x0, x1, x2) < 0 || Math.min(x0, x1, x2) > w || Math.max(y0, y1, y2) < 0 || Math.min(y0, y1, y2) > h) continue;
        const area = Math.abs((x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)); if (area < (rangeTarget ? .012 : this._overlay ? .20 : .45)) continue;
        const depth = -(a.z + bb.z + c.z) / 3;
        const fog = this._fog ? clamp((depth - this._fog.near) / (this._fog.far - this._fog.near), 0, .96) : 0;
        // Preserve the target face and readable range signs. Hundreds of tiny
        // textured wood/metal triangles would dominate Canvas raster time;
        // those keep their sampled material color and geometric detail.
        const texture = tex && uv && textureSurface && (rangeTarget || area > 5) && (!tex.repeat || tex.repeat.x <= 1.01 && tex.repeat.y <= 1.01) ? tex : null;
        const fr = r * light, fg = g * light, fb = b * light;
        this._triangles.push({ x0, y0, x1, y1, x2, y2, depth, sortDepth: anchoredDepth ?? depth, targetLayer: mesh.userData.compatTargetLayer || 0, rangeTarget, cutout: !!mesh.userData.compatCutout, fill: css(fr * (1 - fog) + .74 * fog, fg * (1 - fog) + .77 * fog, fb * (1 - fog) + .73 * fog, material.opacity ?? 1), opacity: material.opacity ?? 1, texture, u0: a.u, v0: a.v, u1: bb.u, v1: bb.v, u2: c.u, v2: c.v, light, fog, tint: [r, g, b] });
      }
    }
  }
  _collectParticles(object, camera) {
    const description = object.userData.rangeParticles, attributes = object.geometry.attributes;
    if (!description || !attributes.position || !attributes.particleAlpha) return;
    const count = Math.min(128, attributes.position.count);
    let records = this._particles.get(object);
    if (!records || records.length !== count) {
      records = Array.from({ length: count }, () => ({ x:0,y:0,width:0,height:0,depth:0,rotation:0,material:{map:description.map,opacity:0,blending:description.additive?THREE.AdditiveBlending:THREE.NormalBlending,color:new THREE.Color()} }));
      this._particles.set(object, records);
    }
    this._modelView.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
    const w = this.domElement.width, h = this.domElement.height, px = camera.projectionMatrix.elements[0] * w * .5, py = camera.projectionMatrix.elements[5] * h * .5;
    for (let i = 0; i < count; i++) {
      const alpha = attributes.particleAlpha.getX(i); if (alpha <= .005) continue;
      this._point.fromBufferAttribute(attributes.position, i).applyMatrix4(this._modelView);
      const depth = -this._point.z; if (depth <= camera.near || depth >= camera.far) continue;
      const size = clamp(attributes.particleSize.getX(i) * py / Math.max(.2, depth), 1, description.maxPixels || 240);
      const x = w * .5 + this._point.x / depth * px, y = h * .5 - this._point.y / depth * py;
      if (x + size < 0 || x - size > w || y + size < 0 || y - size > h) continue;
      const item = records[i]; item.x = x; item.y = y; item.depth = depth; item.width = item.height = size;
      item.rotation = attributes.particleRotation?.getX(i) || 0;
      item.material.opacity = alpha * clamp((depth - .10) / .38, 0, 1);
      if (attributes.particleColor) item.material.color.fromBufferAttribute(attributes.particleColor, i);
      this._sprites.push(item);
    }
  }
  _cutoutTrianglePath(t) {
    // Offset each edge, not each vertex away from the centroid: the latter
    // barely widens the long edges of a thin CircleGeometry fan triangle.
    // Bevel joins bound every new corner to .55 px from its original vertex,
    // avoiding arbitrarily long miters on small or nearly edge-on targets.
    const ctx = this.context, dx01 = t.x1 - t.x0, dy01 = t.y1 - t.y0;
    const dx12 = t.x2 - t.x1, dy12 = t.y2 - t.y1, dx20 = t.x0 - t.x2, dy20 = t.y0 - t.y2;
    const pad = dx01 * (t.y2 - t.y0) - dy01 * (t.x2 - t.x0) >= 0 ? .55 : -.55;
    const e01 = pad / (Math.hypot(dx01, dy01) || 1), e12 = pad / (Math.hypot(dx12, dy12) || 1), e20 = pad / (Math.hypot(dx20, dy20) || 1);
    const nx01 = dy01 * e01, ny01 = -dx01 * e01, nx12 = dy12 * e12, ny12 = -dx12 * e12, nx20 = dy20 * e20, ny20 = -dx20 * e20;
    ctx.beginPath();
    ctx.moveTo(t.x0 + nx20, t.y0 + ny20); ctx.lineTo(t.x0 + nx01, t.y0 + ny01);
    ctx.lineTo(t.x1 + nx01, t.y1 + ny01); ctx.lineTo(t.x1 + nx12, t.y1 + ny12);
    ctx.lineTo(t.x2 + nx12, t.y2 + ny12); ctx.lineTo(t.x2 + nx20, t.y2 + ny20);
    ctx.closePath();
  }
  _texturedTriangle(t) {
    const ctx = this.context, image = t.texture.image, w = image.width, h = image.height;
    const u0 = t.u0 * w, u1 = t.u1 * w, u2 = t.u2 * w;
    const v0 = (t.texture.flipY ? 1 - t.v0 : t.v0) * h, v1 = (t.texture.flipY ? 1 - t.v1 : t.v1) * h, v2 = (t.texture.flipY ? 1 - t.v2 : t.v2) * h;
    const denominator = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
    if (Math.abs(denominator) < 1e-7) return false;
    const a = (t.x0 * (v1 - v2) + t.x1 * (v2 - v0) + t.x2 * (v0 - v1)) / denominator;
    const b = (t.y0 * (v1 - v2) + t.y1 * (v2 - v0) + t.y2 * (v0 - v1)) / denominator;
    const c = (t.x0 * (u2 - u1) + t.x1 * (u0 - u2) + t.x2 * (u1 - u0)) / denominator;
    const d = (t.y0 * (u2 - u1) + t.y1 * (u0 - u2) + t.y2 * (u1 - u0)) / denominator;
    const e = (t.x0 * (u1 * v2 - u2 * v1) + t.x1 * (u2 * v0 - u0 * v2) + t.x2 * (u0 * v1 - u1 * v0)) / denominator;
    const f = (t.y0 * (u1 * v2 - u2 * v1) + t.y1 * (u2 * v0 - u0 * v2) + t.y2 * (u0 * v1 - u1 * v0)) / denominator;
    ctx.save(); ctx.clip(); ctx.globalAlpha = t.opacity;
    // Target rings and impact edges can be subpixel at spotting distances.
    // Request area-aware minification without raising the scene's pixel budget.
    if (t.rangeTarget) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
    ctx.transform(a, b, c, d, e, f); ctx.drawImage(image, 0, 0); ctx.restore();
    // Damage textures contain actual transparent openings. Full-triangle
    // shading would paint those openings shut after drawing the image.
    if (!t.cutout && t.light < .96) { ctx.fillStyle = `rgba(0,0,0,${clamp(1 - t.light, 0, .65)})`; ctx.fill(); }
    if (!t.cutout && t.fog > .015) { ctx.fillStyle = `rgba(189,196,186,${t.fog})`; ctx.fill(); }
    return true;
  }
  render(scene, camera) {
    if (this.info.autoReset) this.info.reset();
    scene.updateMatrixWorld(); if (!camera.parent) camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this._projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this._frustum.setFromProjectionMatrix(this._projectionView);
    this._lightView.copy(this._light).transformDirection(camera.matrixWorldInverse);
    this._fog = !this._overlay && scene.fog?.isFog ? scene.fog : null;
    this._triangles.length = 0; this._sprites.length = 0;
    if (!this._overlay) this._background(camera);
    const visit = object => {
      if (!object.visible) return;
      if (object.isInstancedMesh) {
        const triangles = (object.geometry.index?.count || object.geometry.attributes.position?.count || 0) / 3;
        const instanceLimit = triangles > 20 ? 80 : triangles <= 4 && object.count > 300 ? 160 : 100;
        const stride = Math.max(1, Math.ceil(object.count / instanceLimit));
        for (let i = 0; i < object.count && this._triangles.length < this.maxTriangles; i += stride) {
          object.getMatrixAt(i, this._instance); const a = this._instance.elements;
          if (Math.abs(a[0]) + Math.abs(a[1]) + Math.abs(a[2]) < 1e-7) continue;
          this._world.multiplyMatrices(object.matrixWorld, this._instance);
          const color = object.instanceColor ? [object.instanceColor.getX(i), object.instanceColor.getY(i), object.instanceColor.getZ(i)] : null;
          this._collectMesh(object, this._world, camera, color);
        }
      } else if (object.isMesh) this._collectMesh(object, object.matrixWorld, camera);
      else if (object.isPoints && object.userData.rangeParticles) this._collectParticles(object, camera);
      else if (object.isSprite && object.material?.opacity > .005) {
        this._point.setFromMatrixPosition(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        const depth = -this._point.z;
        if (depth > camera.near && depth < camera.far) {
          const w = this.domElement.width, h = this.domElement.height, scale = object.getWorldScale(this._direction), factor = camera.projectionMatrix.elements[5] * h * .5 / depth;
          const x = w * .5 + this._point.x / depth * camera.projectionMatrix.elements[0] * w * .5, y = h * .5 - this._point.y * factor;
          if (x > -200 && x < w + 200 && y > -200 && y < h + 200) this._sprites.push({ x, y, width: scale.x * factor, height: scale.y * factor, material: object.material, rotation: object.material.rotation || 0, depth });
        }
      }
      for (const child of object.children) visit(child);
    };
    visit(scene);
    // Backing and face share one target-depth anchor. Their two triangles
    // cannot swap painter order as the camera sways a fraction of a degree.
    this._triangles.sort((a, b) => b.sortDepth - a.sortDepth || a.targetLayer - b.targetLayer || b.depth - a.depth);
    const ctx = this.context; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (const t of this._triangles) {
      if (t.texture && t.cutout && t.rangeTarget) this._cutoutTrianglePath(t);
      else {
        // Ordinary opaque geometry keeps the existing inexpensive seam pad.
        const cx = (t.x0 + t.x1 + t.x2) / 3, cy = (t.y0 + t.y1 + t.y2) / 3, pad = t.opacity > .98 && !t.texture ? .24 : 0;
        const e0 = pad / (Math.hypot(t.x0 - cx, t.y0 - cy) || 1), e1 = pad / (Math.hypot(t.x1 - cx, t.y1 - cy) || 1), e2 = pad / (Math.hypot(t.x2 - cx, t.y2 - cy) || 1);
        ctx.beginPath(); ctx.moveTo(t.x0 + (t.x0 - cx) * e0, t.y0 + (t.y0 - cy) * e0); ctx.lineTo(t.x1 + (t.x1 - cx) * e1, t.y1 + (t.y1 - cy) * e1); ctx.lineTo(t.x2 + (t.x2 - cx) * e2, t.y2 + (t.y2 - cy) * e2); ctx.closePath();
      }
      if (!(t.texture && t.cutout)) { ctx.fillStyle = t.fill; ctx.fill(); }
      if (t.texture) this._texturedTriangle(t);
    }
    this._sprites.sort((a, b) => b.depth - a.depth);
    for (const s of this._sprites) {
      const mat = s.material, texture = this._textureData(mat.map); ctx.globalAlpha = mat.opacity;
      if (mat.blending === THREE.AdditiveBlending) ctx.globalCompositeOperation = 'lighter';
      if (texture) {
        ctx.save();ctx.translate(s.x,s.y);if(s.rotation)ctx.rotate(s.rotation);ctx.drawImage(texture.image,-s.width/2,-s.height/2,s.width,s.height);ctx.restore();
      }
      else { ctx.fillStyle = mat.color?.getStyle() || '#ead1a1'; ctx.beginPath(); ctx.ellipse(s.x, s.y, s.width / 2, s.height / 2, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    this.info.render.calls += this._triangles.length + this._sprites.length;
    this.info.render.triangles += this._triangles.length;
  }
}
