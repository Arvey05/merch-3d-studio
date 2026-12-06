/* global THREE */
(function () {
  'use strict';

  const canvas = document.getElementById('three-canvas');
  const angleReadout = document.getElementById('angle-readout');
  const glbNameEl = document.getElementById('glb-name');
  const glbSourceHint = document.getElementById('glb-source-hint');
  const specBadge = document.getElementById('spec-badge');
  const brandSubtitle = document.getElementById('brand-subtitle');
  const sidebar = document.getElementById('sidebar');

  // --- State ---
  const state = {
    product: 'lanyard', // 'lanyard' | 'tshirt'
    lanyardWidth: '075', // '050' | '0625' | '075' | '100'
    roughness: 0.62,
    modelTiltDeg: 0,
    // Lanyard state
    showBuckle: true,
    showClasp: true,
    buckleColor: '#0d0f13',
    mirrorBack: false,
    frontOrient: 'outward',
    backOrient: 'outward',
    dropperMode: 'continuous',
    bottomContRotDeg: 0,
    bottomFrontRotDeg: 0,
    bottomBackRotDeg: 0,
    // T-Shirt state
    shirtColor: '#151922',
    shirtMatchTrim: true,
    shirtSleeveColor: '#0f2544',
    shirtCollarColor: '#0f2544',
    shirtFrontScale: 46,
    shirtFrontY: 36,
    shirtFrontX: 50,
    shirtBackScale: 58,
    shirtBackY: 38,
    shirtBackX: 50,
    // Studio state
    navTool: 'orbit',
    autoSpin: true,
    lightPreset: 'softbox',
    exposure: 1.05,
    bgColor: '#0e1726',
    ditherMode: 1,
    ditherScale: 3.0,
    ditherStrength: 0.42,
  };

  // --- Renderer ---
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = state.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;

  // --- Background Dither-Tech Scene ---
  const bgScene = new THREE.Scene();
  const bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const bgUniforms = {
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uBaseColor: { value: new THREE.Color(state.bgColor) },
    uMode: { value: state.ditherMode },
    uScale: { value: state.ditherScale },
    uStrength: { value: state.ditherStrength },
  };

  const bgMaterial = new THREE.ShaderMaterial({
    uniforms: bgUniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 uResolution;
      uniform vec3 uBaseColor;
      uniform int uMode;
      uniform float uScale;
      uniform float uStrength;
      varying vec2 vUv;

      float bayer8(vec2 p) {
        int x = int(mod(p.x, 8.0));
        int y = int(mod(p.y, 8.0));
        int index = x + y * 8;
        int m[64];
        m[0]=0;  m[1]=32; m[2]=8;  m[3]=40; m[4]=2;  m[5]=34; m[6]=10; m[7]=42;
        m[8]=48; m[9]=16; m[10]=56;m[11]=24;m[12]=50;m[13]=18;m[14]=58;m[15]=26;
        m[16]=12;m[17]=44;m[18]=4; m[19]=36;m[20]=14;m[21]=46;m[22]=6; m[23]=38;
        m[24]=60;m[25]=28;m[26]=52;m[27]=20;m[28]=62;m[29]=30;m[30]=54;m[31]=22;
        m[32]=3; m[33]=35;m[34]=11;m[35]=43;m[36]=1; m[37]=33;m[38]=9; m[39]=41;
        m[40]=51;m[41]=19;m[42]=59;m[43]=27;m[44]=49;m[45]=17;m[46]=57;m[47]=25;
        m[48]=15;m[49]=47;m[50]=7; m[51]=39;m[52]=13;m[53]=45;m[54]=5; m[55]=37;
        m[56]=63;m[57]=31;m[58]=55;m[59]=23;m[60]=61;m[61]=29;m[62]=53;m[63]=21;
        for (int i = 0; i < 64; i++) {
          if (i == index) return (float(m[i]) + 0.5) / 64.0;
        }
        return 0.5;
      }

      void main() {
        vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
        vec2 centered = (vUv - 0.5) * aspect;
        float dist = length(centered);

        float radial = smoothstep(1.15, 0.05, dist);
        float luma = dot(uBaseColor, vec3(0.299, 0.587, 0.114));
        bool isLight = luma > 0.55;

        vec3 hi = isLight
          ? min(uBaseColor + vec3(0.06), vec3(1.0))
          : min(uBaseColor * 1.48 + vec3(0.03, 0.05, 0.08), vec3(1.0));
        vec3 lo = isLight
          ? max(uBaseColor * 0.80, vec3(0.0))
          : max(uBaseColor * 0.42, vec3(0.0));

        vec3 grad = mix(lo, hi, radial);

        if (uMode == 0 || uStrength <= 0.001) {
          gl_FragColor = vec4(grad, 1.0);
          return;
        }

        vec2 cell = floor(gl_FragCoord.xy / max(uScale, 1.0));
        float pattern = 0.0;

        if (uMode == 1) {
          float b = bayer8(cell);
          float q = step(b, radial * 0.88 + 0.06);
          float gridLine = (mod(cell.x, 24.0) < 1.0 || mod(cell.y, 24.0) < 1.0) ? 0.12 : 0.0;
          pattern = mix(0.0, 1.0, q) + (isLight ? -gridLine : gridLine);
        } else if (uMode == 2) {
          vec2 local = fract(gl_FragCoord.xy / (max(uScale, 1.0) * 3.0)) - 0.5;
          float r = length(local);
          float radius = mix(0.08, 0.46, radial);
          pattern = 1.0 - smoothstep(radius - 0.04, radius + 0.04, r);
        } else {
          float b = bayer8(cell);
          float scan = mod(cell.y, 2.0) < 1.0 ? 0.85 : 1.15;
          pattern = step(b, radial * scan * 0.85);
        }

        vec3 dithered = mix(lo, hi, clamp(pattern, 0.0, 1.0));
        vec3 finalCol = mix(grad, dithered, uStrength);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMaterial));

  // --- Main 3D Scene & Camera ---
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 250);

  // High-Contrast Studio Equirectangular Reflection Map
  (function buildStudioEnv() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#1e2636');
    bg.addColorStop(0.45, '#0b0e14');
    bg.addColorStop(1, '#06080c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    const drawSoftbox = (x, y, w, h, color, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(
        x + w / 2,
        y + h / 2,
        4,
        x + w / 2,
        y + h / 2,
        Math.max(w, h) * 0.65
      );
      g.addColorStop(0, color);
      g.addColorStop(0.55, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    };

    drawSoftbox(620, 40, 260, 180, '#ffffff', 0.95);
    drawSoftbox(90, 60, 70, 320, '#dbeafe', 0.85);
    drawSoftbox(760, 270, 180, 110, '#fde68a', 0.35);
    drawSoftbox(320, 10, 380, 70, '#f8fafc', 0.75);

    const eqTex = new THREE.CanvasTexture(c);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.encoding = THREE.sRGBEncoding;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(eqTex);
    scene.environment = envRT.texture;
    eqTex.dispose();
    pmrem.dispose();
  })();

  // --- Studio Lights + Presets ---
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0b0e14, 0.45);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.75);
  keyLight.position.set(10, 14, 13);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 50;
  keyLight.shadow.camera.left = -10;
  keyLight.shadow.camera.right = 10;
  keyLight.shadow.camera.top = 14;
  keyLight.shadow.camera.bottom = -14;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.04;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.48);
  fillLight.position.set(-12, 3, 8);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xcbe4ff, 1.15);
  rimLight.position.set(-5, 9, -15);
  scene.add(rimLight);

  const LIGHT_PRESETS = {
    softbox: {
      hemiSky: 0xdbeafe,
      hemiGround: 0x0b0e14,
      hemiInt: 0.45,
      keyColor: 0xfffaf4,
      keyInt: 1.75,
      keyPos: [10, 14, 13],
      fillColor: 0x93c5fd,
      fillInt: 0.48,
      fillPos: [-12, 3, 8],
      rimColor: 0xcbe4ff,
      rimInt: 1.15,
      rimPos: [-5, 9, -15],
    },
    dramatic: {
      hemiSky: 0x8ba3c7,
      hemiGround: 0x090b10,
      hemiInt: 0.28,
      keyColor: 0xffffff,
      keyInt: 2.2,
      keyPos: [12, 10, 8],
      fillColor: 0x3b5b8c,
      fillInt: 0.22,
      fillPos: [-12, -2, 6],
      rimColor: 0x38bdf8,
      rimInt: 1.95,
      rimPos: [-8, 8, -14],
    },
    daylight: {
      hemiSky: 0xe6f2ff,
      hemiGround: 0x3d3328,
      hemiInt: 0.72,
      keyColor: 0xffe4b8,
      keyInt: 1.85,
      keyPos: [11, 14, 10],
      fillColor: 0x9ecbff,
      fillInt: 0.6,
      fillPos: [-10, 6, 8],
      rimColor: 0xffdfad,
      rimInt: 0.95,
      rimPos: [-4, 10, -12],
    },
    cyber: {
      hemiSky: 0x93c5fd,
      hemiGround: 0x2e1042,
      hemiInt: 0.42,
      keyColor: 0x67e8f9,
      keyInt: 1.75,
      keyPos: [10, 9, 12],
      fillColor: 0xc084fc,
      fillInt: 1.0,
      fillPos: [-12, 3, 7],
      rimColor: 0xf472b6,
      rimInt: 1.7,
      rimPos: [0, 10, -14],
    },
    flat: {
      hemiSky: 0xffffff,
      hemiGround: 0xd8dee9,
      hemiInt: 1.3,
      keyColor: 0xffffff,
      keyInt: 0.65,
      keyPos: [4, 8, 16],
      fillColor: 0xffffff,
      fillInt: 0.65,
      fillPos: [-6, 6, 14],
      rimColor: 0xffffff,
      rimInt: 0.5,
      rimPos: [0, 6, -14],
    },
  };

  function applyLightPreset(name) {
    const p = LIGHT_PRESETS[name] || LIGHT_PRESETS.softbox;
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiInt;
    keyLight.color.setHex(p.keyColor);
    keyLight.intensity = p.keyInt;
    keyLight.position.set(...p.keyPos);
    fillLight.color.setHex(p.fillColor);
    fillLight.intensity = p.fillInt;
    fillLight.position.set(...p.fillPos);
    rimLight.color.setHex(p.rimColor);
    rimLight.intensity = p.rimInt;
    rimLight.position.set(...p.rimPos);
  }
  applyLightPreset(state.lightPreset);

  // --- Procedural Normal & Roughness Maps (Polyester Twill & Cotton Jersey) ---
  function createFabricMaps(repeatX, repeatY, style) {
    const size = 256;
    const normCanvas = document.createElement('canvas');
    normCanvas.width = size;
    normCanvas.height = size;
    const nCtx = normCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');

    const nImg = nCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        let dx, dy, rVal;
        if (style === 'cotton') {
          // Fine organic combed-cotton micro-grain (no regular sine-wave moire!)
          const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          const n1 = h1 - Math.floor(h1) - 0.5;
          const h2 = Math.sin(x * 39.346 + y * 11.135) * 24634.6345;
          const n2 = h2 - Math.floor(h2) - 0.5;
          dx = n1 * 0.65;
          dy = n2 * 0.65;
          rVal = Math.max(200, Math.min(248, Math.round(226 + n1 * 22)));
        } else {
          // Ribbed polyester lanyard twill
          const ribX = Math.sin((x / size) * Math.PI * 32);
          const twill = Math.sin(((x + y * 2) / size) * Math.PI * 16) * 0.45;
          dx = ribX * 0.65 + twill * 0.35;
          dy = Math.cos((y / size) * Math.PI * 24) * 0.35 + twill * 0.25;
          rVal = Math.max(110, Math.min(245, Math.round(185 + (ribX * 28 + twill * 18))));
        }

        nImg.data[idx] = Math.max(0, Math.min(255, Math.round(128 + dx * 56)));
        nImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dy * 56)));
        nImg.data[idx + 2] = 245;
        nImg.data[idx + 3] = 255;

        rImg.data[idx] = rVal;
        rImg.data[idx + 1] = rVal;
        rImg.data[idx + 2] = rVal;
        rImg.data[idx + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const normalMap = new THREE.CanvasTexture(normCanvas);
    normalMap.wrapS = THREE.RepeatWrapping;
    normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(repeatX, repeatY);
    normalMap.anisotropy = maxAniso;

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(repeatX, repeatY);
    roughnessMap.anisotropy = maxAniso;

    return { normalMap, roughnessMap };
  }

  const strapMaps = createFabricMaps(62, 2, 'twill');
  const dropperMaps = createFabricMaps(8, 2, 'twill');
  const cottonMaps = createFabricMaps(14, 14, 'cotton');

  function makeCanvasTex(c) {
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.flipY = false;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    return tex;
  }

  // =========================================================================
  // LANYARD SAMPLE TEXTURES & MATERIALS
  // =========================================================================
  function createSampleStrap(variant) {
    const w = 3200;
    const h = 75;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    if (variant === 'front') {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#071426');
      grad.addColorStop(0.5, '#0e294b');
      grad.addColorStop(1, '#071426');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      for (let x = 0; x < w; x += 48) {
        ctx.fillRect(x, 0, 12, 8);
        ctx.fillRect(x + 24, h - 8, 12, 8);
      }

      ctx.fillStyle = '#f2f7ff';
      ctx.font = 'bold 28px "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      const label = 'BULSU MSC  //  TECH MERCH  //  32" × 3/4"  ';
      for (let x = 80; x < w - 120; x += 640) {
        ctx.fillText(label, x, h / 2 + 1);
      }
    } else {
      ctx.fillStyle = '#eef2f7';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#0e294b';
      ctx.fillRect(0, 0, w, 7);
      ctx.fillRect(0, h - 7, w, 7);

      ctx.fillStyle = '#38bdf8';
      for (let x = 40; x < w; x += 160) {
        ctx.fillRect(x, h / 2 - 4, 28, 8);
      }

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      const label = 'REVERSIBLE BACK  •  SIDE B  •  DESIGN PREVIEW';
      for (let x = 140; x < w - 160; x += 720) {
        ctx.fillText(label, x, h / 2 + 1);
      }
    }

    return { tex: makeCanvasTex(c), dataUrl: c.toDataURL('image/png'), width: w, height: h };
  }

  function createSampleDropperSingle(variant) {
    const w = 150;
    const h = 300;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    if (variant === 'front') {
      ctx.fillStyle = '#0a192f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, 10, h);
      ctx.fillRect(w - 10, 0, 10, h);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 26px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BULSU', w / 2, h / 2 - 22);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 22px "Segoe UI", sans-serif';
      ctx.fillText('MSC', w / 2, h / 2 + 12);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 14px "Segoe UI", sans-serif';
      ctx.fillText('26 - 27', w / 2, h / 2 + 42);
    } else {
      ctx.fillStyle = '#eef2f7';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0e294b';
      ctx.fillRect(0, 0, 10, h);
      ctx.fillRect(w - 10, 0, 10, h);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SIDE B', w / 2, h / 2 - 14);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 15px "Segoe UI", sans-serif';
      ctx.fillText('DROPPER', w / 2, h / 2 + 18);
    }

    return { canvas: c, tex: makeCanvasTex(c), dataUrl: c.toDataURL('image/png'), width: w, height: h };
  }

  function createSampleDropperContinuous() {
    const w = 150;
    const h = 600;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#0a192f';
    ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, 10, h);
    ctx.fillRect(w - 10, 0, 10, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BULSU', w / 2, 125);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px "Segoe UI", sans-serif';
    ctx.fillText('MSC', w / 2, 160);

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, h / 2 - 4, w, 8);

    ctx.fillStyle = '#102542';
    ctx.fillRect(0, h / 2 + 4, w, h / 2 - 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, h / 2 + 4, 10, h / 2 - 4);
    ctx.fillRect(w - 10, h / 2 + 4, 10, h / 2 - 4);
    ctx.save();
    ctx.translate(w / 2, 450);
    ctx.scale(1, -1);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px "Segoe UI", sans-serif';
    ctx.fillText('TECH', 0, -14);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.fillText('26 - 27', 0, 18);
    ctx.restore();

    return { source: c, dataUrl: c.toDataURL('image/png'), width: w, height: h };
  }

  function sliceContinuousDropper(sourceImg, rotDeg) {
    const sw = sourceImg.naturalWidth || sourceImg.width;
    const sh = sourceImg.naturalHeight || sourceImg.height;
    const rad = THREE.MathUtils.degToRad(rotDeg);
    const swap = rotDeg % 180 !== 0;

    const rw = swap ? sh : sw;
    const rh = swap ? sw : sh;

    const full = document.createElement('canvas');
    full.width = rw;
    full.height = rh;
    const fCtx = full.getContext('2d');
    fCtx.translate(rw / 2, rh / 2);
    fCtx.rotate(rad);
    fCtx.drawImage(sourceImg, -sw / 2, -sh / 2, sw, sh);

    const halfH = Math.max(1, Math.floor(rh / 2));

    const frontC = document.createElement('canvas');
    frontC.width = rw;
    frontC.height = halfH;
    frontC.getContext('2d').drawImage(full, 0, 0, rw, halfH, 0, 0, rw, halfH);

    const backC = document.createElement('canvas');
    backC.width = rw;
    backC.height = halfH;
    const bCtx = backC.getContext('2d');
    bCtx.translate(0, halfH);
    bCtx.scale(1, -1);
    bCtx.drawImage(full, 0, halfH, rw, rh - halfH, 0, 0, rw, halfH);

    return { frontTex: makeCanvasTex(frontC), backTex: makeCanvasTex(backC) };
  }

  const frontSample = createSampleStrap('front');
  const backSample = createSampleStrap('back');
  const dropperContSample = createSampleDropperContinuous();
  const dropperFrontSample = createSampleDropperSingle('front');
  const dropperBackSample = createSampleDropperSingle('back');

  let frontTex = frontSample.tex;
  let backTex = backSample.tex;
  let dropperContSource = dropperContSample.source;
  let dropperContSliced = sliceContinuousDropper(dropperContSource, state.bottomContRotDeg);
  let dropperFrontSepTex = dropperFrontSample.tex;
  let dropperBackSepTex = dropperBackSample.tex;

  const frontMat = new THREE.MeshPhysicalMaterial({
    map: frontTex,
    normalMap: strapMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: strapMaps.roughnessMap,
    roughness: state.roughness,
    metalness: 0.02,
    sheen: 0.18,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x94a3b8),
    envMapIntensity: 0.42,
  });

  const backMat = new THREE.MeshPhysicalMaterial({
    map: backTex,
    normalMap: strapMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: strapMaps.roughnessMap,
    roughness: state.roughness,
    metalness: 0.02,
    sheen: 0.18,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x94a3b8),
    envMapIntensity: 0.42,
  });

  const dropperFrontMat = new THREE.MeshPhysicalMaterial({
    map: dropperContSliced.frontTex,
    normalMap: dropperMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: dropperMaps.roughnessMap,
    roughness: state.roughness,
    metalness: 0.02,
    sheen: 0.18,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x94a3b8),
    envMapIntensity: 0.42,
  });

  const dropperBackMat = new THREE.MeshPhysicalMaterial({
    map: dropperContSliced.backTex,
    normalMap: dropperMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: dropperMaps.roughnessMap,
    roughness: state.roughness,
    metalness: 0.02,
    sheen: 0.18,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x94a3b8),
    envMapIntensity: 0.42,
  });

  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x090b0f,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const stitchMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.72,
    metalness: 0.04,
  });

  const buckleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(state.buckleColor),
    roughness: 0.44,
    metalness: 0.03,
    clearcoat: 0.06,
    clearcoatRoughness: 0.65,
    envMapIntensity: 0.65,
  });

  const buckleCavityMat = new THREE.MeshStandardMaterial({
    color: 0x050608,
    roughness: 0.92,
    metalness: 0.0,
  });

  const metalMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.98,
    clearcoat: 0.25,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });

  // =========================================================================
  // T-SHIRT SAMPLE GRAPHICS, 2D COMPOSER & COTTON PBR MATERIALS
  // =========================================================================
  function createSampleShirtGraphic(side) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 1024, 1024);
    ctx.scale(2, 2);

    if (side === 'front') {
      // Minimalist geometric BulSU MSC chest crest (crisp 1024x1024)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 10;
      ctx.strokeRect(86, 130, 340, 220);

      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(86, 130, 340, 14);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 72px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BULSU', 256, 212);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 44px "Segoe UI", sans-serif';
      ctx.fillText('MSC // 26-27', 256, 286);
    } else {
      // Bold technical back graphic (crisp 1024x1024)
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        ctx.strokeRect(56 + i * 10, 60 + i * 10, 400 - i * 20, 392 - i * 20);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 84px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BUILD', 256, 185);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('FUTURE', 256, 275);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 24px "Segoe UI", sans-serif';
      ctx.fillText('MICROSOFT STUDENT COMMUNITY', 256, 355);
    }

    return { source: c, dataUrl: c.toDataURL('image/png') };
  }

  const shirtFrontSample = createSampleShirtGraphic('front');
  const shirtBackSample = createSampleShirtGraphic('back');

  let shirtFrontSource = shirtFrontSample.source;
  let shirtBackSource = shirtBackSample.source;

  // High-resolution 2048x2048 (2K) print canvases for ultra-crisp T-shirt graphics
  const shirtFrontCanvas = document.createElement('canvas');
  shirtFrontCanvas.width = 2048;
  shirtFrontCanvas.height = 2048;
  const shirtFrontTex = makeCanvasTex(shirtFrontCanvas);
  shirtFrontTex.minFilter = THREE.LinearMipmapLinearFilter;
  shirtFrontTex.magFilter = THREE.LinearFilter;

  const shirtBackCanvas = document.createElement('canvas');
  shirtBackCanvas.width = 2048;
  shirtBackCanvas.height = 2048;
  const shirtBackTex = makeCanvasTex(shirtBackCanvas);
  shirtBackTex.minFilter = THREE.LinearMipmapLinearFilter;
  shirtBackTex.magFilter = THREE.LinearFilter;

  const shirtFrontMat = new THREE.MeshPhysicalMaterial({
    map: shirtFrontTex,
    normalMap: cottonMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: cottonMaps.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.08,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x555d6b),
    envMapIntensity: 0.22,
  });

  const shirtBackMat = new THREE.MeshPhysicalMaterial({
    map: shirtBackTex,
    normalMap: cottonMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: cottonMaps.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.08,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x555d6b),
    envMapIntensity: 0.22,
  });

  const shirtBaseMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(state.shirtColor),
    normalMap: cottonMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: cottonMaps.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.08,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x555d6b),
    envMapIntensity: 0.22,
  });

  const shirtSleeveMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(state.shirtColor),
    normalMap: cottonMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: cottonMaps.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.08,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x555d6b),
    envMapIntensity: 0.22,
  });

  const shirtCollarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(state.shirtColor),
    normalMap: cottonMaps.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: cottonMaps.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.08,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x555d6b),
    envMapIntensity: 0.22,
  });

  function renderShirtComposite(side) {
    const c = side === 'front' ? shirtFrontCanvas : shirtBackCanvas;
    const tex = side === 'front' ? shirtFrontTex : shirtBackTex;
    const src = side === 'front' ? shirtFrontSource : shirtBackSource;
    const scalePct = side === 'front' ? state.shirtFrontScale : state.shirtBackScale;
    const xPct = side === 'front' ? state.shirtFrontX : state.shirtBackX;
    const yPct = side === 'front' ? state.shirtFrontY : state.shirtBackY;

    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = state.shirtColor;
    ctx.fillRect(0, 0, c.width, c.height);

    if (src) {
      const sw = src.naturalWidth || src.width;
      const sh = src.naturalHeight || src.height;
      const drawW = (scalePct / 100) * c.width;
      const drawH = drawW * (sh / Math.max(sw, 1));
      const cx = (xPct / 100) * c.width;
      const cy = (yPct / 100) * c.height;
      ctx.drawImage(src, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    }
    tex.needsUpdate = true;
  }

  function updateAllShirtMaterials() {
    shirtBaseMat.color.set(state.shirtColor).convertSRGBToLinear();
    const sleeveHex = state.shirtMatchTrim ? state.shirtColor : state.shirtSleeveColor;
    const collarHex = state.shirtMatchTrim ? state.shirtColor : state.shirtCollarColor;
    shirtSleeveMat.color.set(sleeveHex).convertSRGBToLinear();
    shirtCollarMat.color.set(collarHex).convertSRGBToLinear();
    renderShirtComposite('front');
    renderShirtComposite('back');
  }
  updateAllShirtMaterials();

  // =========================================================================
  // GLB LOADER & PRODUCT MODEL MOUNTING (LANYARD + T-SHIRT)
  // =========================================================================
  const modelRoot = new THREE.Group();
  scene.add(modelRoot);

  const gltfLoader = new THREE.GLTFLoader();
  let namedMeshes = {};
  let detailFocusPoint = new THREE.Vector3(0, -8.5, 0);

  function updateStrapOrientations() {
    if (frontMat.map) {
      frontMat.map.center.set(0.5, 0.5);
      frontMat.map.rotation = state.frontOrient === 'inward' ? Math.PI : 0;
      frontMat.map.needsUpdate = true;
    }
    if (backMat.map) {
      backMat.map.center.set(0.5, 0.5);
      backMat.map.rotation = state.backOrient === 'inward' ? Math.PI : 0;
      backMat.map.needsUpdate = true;
    }
    const fBtn = document.getElementById('front-orient');
    const bBtn = document.getElementById('back-orient');
    if (fBtn) {
      fBtn.textContent = state.frontOrient === 'inward' ? 'Inward' : 'Outward';
      fBtn.classList.toggle('is-active', state.frontOrient === 'inward');
    }
    if (bBtn) {
      bBtn.textContent = state.backOrient === 'inward' ? 'Inward' : 'Outward';
      bBtn.classList.toggle('is-active', state.backOrient === 'inward');
    }
  }

  function syncMirroredBackTexture() {
    if (state.mirrorBack) {
      const cloned = frontTex.clone();
      cloned.needsUpdate = true;
      if (backMat.map && backMat.map !== backTex && backMat.map !== backSample.tex && backMat.map !== frontTex) {
        backMat.map.dispose();
      }
      backMat.map = cloned;
    } else {
      if (backMat.map && backMat.map !== backTex && backMat.map !== backSample.tex && backMat.map !== frontTex) {
        backMat.map.dispose();
      }
      backMat.map = backTex;
    }
    backMat.needsUpdate = true;
    updateStrapOrientations();
  }

  function applyDropperMaterials() {
    if (state.dropperMode === 'continuous') {
      if (dropperContSliced) {
        dropperContSliced.frontTex.dispose();
        dropperContSliced.backTex.dispose();
      }
      dropperContSliced = sliceContinuousDropper(dropperContSource, state.bottomContRotDeg);
      dropperFrontMat.map = dropperContSliced.frontTex;
      dropperBackMat.map = dropperContSliced.backTex;
      document.getElementById('bottom-rotate').textContent = `Rot ${state.bottomContRotDeg}°`;
    } else {
      dropperFrontSepTex.center.set(0.5, 0.5);
      dropperFrontSepTex.rotation = THREE.MathUtils.degToRad(state.bottomFrontRotDeg);
      dropperFrontSepTex.needsUpdate = true;

      dropperBackSepTex.center.set(0.5, 0.5);
      dropperBackSepTex.rotation = THREE.MathUtils.degToRad(state.bottomBackRotDeg);
      dropperBackSepTex.needsUpdate = true;

      dropperFrontMat.map = dropperFrontSepTex;
      dropperBackMat.map = dropperBackSepTex;
      document.getElementById('bottom-front-rotate').textContent = `Rot ${state.bottomFrontRotDeg}°`;
      document.getElementById('bottom-back-rotate').textContent = `Rot ${state.bottomBackRotDeg}°`;
    }
    dropperFrontMat.needsUpdate = true;
    dropperBackMat.needsUpdate = true;
  }

  function applyVisibility() {
    if (state.product !== 'lanyard') return;
    const buckleKeys = ['Buckle_Body', 'Buckle_Cavity', 'Dropper_Front', 'Dropper_Back', 'Dropper_Edge', 'Dropper_Stitches'];
    for (const k of buckleKeys) {
      if (namedMeshes[k]) namedMeshes[k].visible = state.showBuckle;
    }
    if (namedMeshes.Metal_Clasp) {
      namedMeshes.Metal_Clasp.visible = state.showClasp;
    }
  }

  /**
   * Normalizes UV coordinates on Marvelous Designer / Clo3D T-shirt meshes
   * into clean [0, 1] space with guaranteed upright, unmirrored orientation.
   */
  function normalizeMeshUVs(mesh, isBackSide) {
    const geom = mesh.geometry;
    const uvAttr = geom.attributes.uv;
    const posAttr = geom.attributes.position;
    if (!uvAttr || !posAttr) return;

    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    let sumX = 0, sumY = 0, sumU = 0, sumV = 0;
    const n = uvAttr.count;
    for (let i = 0; i < n; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
      sumX += posAttr.getX(i);
      sumY += posAttr.getY(i);
      sumU += u;
      sumV += v;
    }
    const meanX = sumX / n, meanY = sumY / n, meanU = sumU / n, meanV = sumV / n;
    let corrU = 0, corrV = 0;
    for (let i = 0; i < n; i++) {
      corrU += (posAttr.getX(i) - meanX) * (uvAttr.getX(i) - meanU);
      corrV += (posAttr.getY(i) - meanY) * (uvAttr.getY(i) - meanV);
    }

    const spanU = Math.max(maxU - minU, 1e-5);
    const spanV = Math.max(maxV - minV, 1e-5);
    // Front (+Z view): left->right is -X->+X; Back (-Z view): left->right is +X->-X
    const flipU = isBackSide ? corrU > 0 : corrU < 0;
    // Top->bottom is +Y->-Y (with flipY=false, v=0 is image top, v=1 is image bottom)
    const flipV = corrV > 0;

    for (let i = 0; i < n; i++) {
      let nu = (uvAttr.getX(i) - minU) / spanU;
      let nv = (uvAttr.getY(i) - minV) / spanV;
      if (flipU) nu = 1.0 - nu;
      if (flipV) nv = 1.0 - nv;
      uvAttr.setXY(i, nu, nv);
    }
    uvAttr.needsUpdate = true;
  }

  function getAncestorNames(obj) {
    const names = [];
    let cur = obj;
    while (cur) {
      if (cur.name) names.push(cur.name.toLowerCase());
      cur = cur.parent;
    }
    return names.join(' ');
  }

  function getAverageNormalZ(mesh) {
    const normAttr = mesh.geometry.attributes.normal;
    if (!normAttr) return 0;
    let sum = 0;
    const step = Math.max(1, Math.floor(normAttr.count / 500));
    let count = 0;
    for (let i = 0; i < normAttr.count; i += step) {
      sum += normAttr.getZ(i);
      count++;
    }
    return count > 0 ? sum / count : 0;
  }

  function mountGltf(gltf, label, mode) {
    while (modelRoot.children.length > 0) {
      modelRoot.remove(modelRoot.children[0]);
    }
    namedMeshes = {};

    const root = gltf.scene;

    if (mode === 'tshirt') {
      const frontMeshes = [];
      const backMeshes = [];

      root.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const path = getAncestorNames(obj);

        if (path.includes('body_front')) {
          frontMeshes.push(obj);
        } else if (path.includes('body_back')) {
          backMeshes.push(obj);
        } else if (path.includes('sleeve')) {
          normalizeMeshUVs(obj, false);
          obj.material = shirtSleeveMat;
        } else if (path.includes('ribbing') || path.includes('collar')) {
          normalizeMeshUVs(obj, false);
          obj.material = shirtCollarMat;
        } else {
          normalizeMeshUVs(obj, false);
          obj.material = shirtBaseMat;
        }
      });

      // Identify outer vs inner mesh on Front & Back by average normal Z & vertex count
      if (frontMeshes.length > 0) {
        frontMeshes.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
        let assignedFront = false;
        for (const m of frontMeshes) {
          normalizeMeshUVs(m, false);
          const avgNz = getAverageNormalZ(m);
          if (!assignedFront && avgNz >= 0) {
            m.material = shirtFrontMat;
            assignedFront = true;
          } else {
            m.material = shirtBaseMat;
            m.castShadow = false;
          }
        }
        if (!assignedFront) frontMeshes[0].material = shirtFrontMat;
      }

      if (backMeshes.length > 0) {
        backMeshes.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
        let assignedBack = false;
        for (const m of backMeshes) {
          normalizeMeshUVs(m, true);
          const avgNz = getAverageNormalZ(m);
          if (!assignedBack && avgNz <= 0) {
            m.material = shirtBackMat;
            assignedBack = true;
          } else {
            m.material = shirtBaseMat;
            m.castShadow = false;
          }
        }
        if (!assignedBack) backMeshes[0].material = shirtBackMat;
      }

      // Normalize T-shirt size cleanly to ~16 units tall centered at origin
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 0) {
        const s = 16.0 / maxDim;
        root.scale.setScalar(s);
        box.setFromObject(root);
        const center = box.getCenter(new THREE.Vector3());
        root.position.sub(center);
      }

      modelRoot.add(root);
      detailFocusPoint.set(0, 1.8, 2.0);
      glbNameEl.textContent = label;
      updateAllShirtMaterials();
      return;
    }

    // Lanyard GLB mounting
    let meshCount = 0;
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      meshCount++;
      obj.castShadow = true;
      obj.receiveShadow = true;

      const n = obj.name || '';
      namedMeshes[n] = obj;

      if (n === 'Strap_Front') {
        obj.material = frontMat;
      } else if (n === 'Strap_Back') {
        obj.material = backMat;
      } else if (n === 'Strap_Edge' || n === 'Dropper_Edge') {
        obj.material = edgeMat;
      } else if (n === 'Dropper_Front') {
        obj.material = dropperFrontMat;
      } else if (n === 'Dropper_Back') {
        obj.material = dropperBackMat;
      } else if (n === 'Dropper_Stitches') {
        obj.material = stitchMat;
      } else if (n === 'Buckle_Body') {
        obj.material = buckleMat;
      } else if (n === 'Buckle_Cavity') {
        obj.material = buckleCavityMat;
      } else if (n === 'Metal_Clasp') {
        obj.material = metalMat;
      } else if (meshCount === 1) {
        obj.material = frontMat;
      }
    });

    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0 && (maxDim < 5 || maxDim > 40)) {
      const s = 18.5 / maxDim;
      root.scale.setScalar(s);
      box.setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      root.position.sub(center);
    }

    modelRoot.add(root);

    if (namedMeshes.Buckle_Body || namedMeshes.Metal_Clasp) {
      const hBox = new THREE.Box3();
      if (namedMeshes.Buckle_Body) hBox.expandByObject(namedMeshes.Buckle_Body);
      if (namedMeshes.Metal_Clasp) hBox.expandByObject(namedMeshes.Metal_Clasp);
      hBox.getCenter(detailFocusPoint);
    } else {
      detailFocusPoint.set(0, -6, 0);
    }

    glbNameEl.textContent = label;
    applyVisibility();
    updateStrapOrientations();
  }

  function base64ToArrayBuffer(b64) {
    const bin = window.atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  const LANYARD_WIDTH_SPECS = {
    '050': { label: '1/2"', inches: '0.50"', ratio: '64.0:1', file: 'lanyard_32x050.glb' },
    '0625': { label: '5/8"', inches: '0.625"', ratio: '51.2:1', file: 'lanyard_32x0625.glb' },
    '075': { label: '3/4"', inches: '0.75"', ratio: '42.67:1', file: 'lanyard_32x075.glb' },
    '100': { label: '1"', inches: '1.00"', ratio: '32.0:1', file: 'lanyard_32x100.glb' },
  };

  function updateLanyardWidthUI() {
    const spec = LANYARD_WIDTH_SPECS[state.lanyardWidth] || LANYARD_WIDTH_SPECS['075'];
    document.querySelectorAll('[data-lanyard-width]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.lanyardWidth === state.lanyardWidth);
    });
    const titleEl = document.getElementById('strap-section-title');
    const ratioEl = document.getElementById('strap-ratio-hint');
    if (titleEl) titleEl.textContent = `Main Strap (32" × ${spec.label})`;
    if (ratioEl) ratioEl.textContent = spec.ratio;
    if (state.product === 'lanyard') {
      specBadge.textContent = `32.0" × ${spec.inches}`;
    }
  }

  function loadProductModel(product) {
    if (product === 'tshirt') {
      gltfLoader.load(
        'assets/t_shirt.glb',
        (gltf) => mountGltf(gltf, 't_shirt.glb', 'tshirt'),
        undefined,
        () => {
          glbNameEl.textContent = 'Use Launch .bat or Swap GLB';
        }
      );
      return;
    }

    const spec = LANYARD_WIDTH_SPECS[state.lanyardWidth] || LANYARD_WIDTH_SPECS['075'];
    const parseEmbedded = () => {
      const b64 =
        (window.EMBEDDED_LANYARD_GLBS && window.EMBEDDED_LANYARD_GLBS[state.lanyardWidth]) ||
        window.EMBEDDED_LANYARD_GLB;
      if (b64) {
        const buf = base64ToArrayBuffer(b64);
        gltfLoader.parse(buf, '', (gltf) => mountGltf(gltf, spec.file, 'lanyard'));
      }
    };

    if (window.location.protocol === 'file:') {
      parseEmbedded();
    } else {
      gltfLoader.load(
        `assets/${spec.file}`,
        (gltf) => mountGltf(gltf, spec.file, 'lanyard'),
        undefined,
        () => parseEmbedded()
      );
    }
  }

  // =========================================================================
  // FLEXIBLE 3D CAMERA (ORBIT, PAN MODE, DOUBLE-CLICK FOCUS, WASD, ZOOM)
  // =========================================================================
  const camCtrl = {
    yaw: 0.35,
    pitch: 0.06,
    distance: 35,
    target: new THREE.Vector3(0, -1.0, 0),
    goalYaw: 0.35,
    goalPitch: 0.06,
    goalDistance: 35,
    goalTarget: new THREE.Vector3(0, -1.0, 0),
    dragging: false,
    panning: false,
    lastX: 0,
    lastY: 0,
  };

  function getDefaultFrame() {
    if (state.product === 'tshirt') {
      return { dist: 34, ty: 0.0, yaw: 0.28, pitch: 0.06 };
    }
    return { dist: 35, ty: -1.0, yaw: 0.35, pitch: 0.06 };
  }

  function resetCameraView() {
    const f = getDefaultFrame();
    camCtrl.goalYaw = f.yaw;
    camCtrl.goalPitch = f.pitch;
    camCtrl.goalDistance = f.dist;
    camCtrl.goalTarget.set(0, f.ty, 0);
  }

  const keysHeld = new Set();
  const raycaster = new THREE.Raycaster();

  function updateCameraPosition() {
    const cp = Math.cos(camCtrl.pitch);
    const sp = Math.sin(camCtrl.pitch);
    const cy = Math.cos(camCtrl.yaw);
    const sy = Math.sin(camCtrl.yaw);

    camera.position.set(
      camCtrl.target.x + camCtrl.distance * cp * sy,
      camCtrl.target.y + camCtrl.distance * sp,
      camCtrl.target.z + camCtrl.distance * cp * cy
    );
    camera.lookAt(camCtrl.target);

    const yawDeg = Math.round(((THREE.MathUtils.radToDeg(camCtrl.yaw) % 360) + 360) % 360);
    const pitchDeg = Math.round(THREE.MathUtils.radToDeg(camCtrl.pitch));
    angleReadout.textContent = `Yaw ${yawDeg}° · Pitch ${pitchDeg}°`;
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    camCtrl.dragging = true;
    camCtrl.panning = e.button === 2 || e.button === 1 || e.shiftKey || state.navTool === 'pan';
    camCtrl.lastX = e.clientX;
    camCtrl.lastY = e.clientY;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!camCtrl.dragging) return;
    const dx = e.clientX - camCtrl.lastX;
    const dy = e.clientY - camCtrl.lastY;
    camCtrl.lastX = e.clientX;
    camCtrl.lastY = e.clientY;

    if (camCtrl.panning) {
      const panSpeed = camCtrl.distance * 0.00145;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      camCtrl.goalTarget.addScaledVector(right, -dx * panSpeed);
      camCtrl.goalTarget.addScaledVector(up, dy * panSpeed);
    } else {
      camCtrl.goalYaw -= dx * 0.0075;
      camCtrl.goalPitch = THREE.MathUtils.clamp(camCtrl.goalPitch + dy * 0.0065, -1.52, 1.52);
    }
  });

  canvas.addEventListener('pointerup', () => {
    camCtrl.dragging = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0012);
      camCtrl.goalDistance = THREE.MathUtils.clamp(camCtrl.goalDistance * factor, 3.5, 65);
    },
    { passive: false }
  );

  canvas.addEventListener('dblclick', (e) => {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(modelRoot.children, true);
    if (hits.length > 0) {
      setAutoSpin(false);
      camCtrl.goalTarget.copy(hits[0].point);
      camCtrl.goalDistance = Math.min(camCtrl.goalDistance, 11.5);
    } else {
      resetCameraView();
    }
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      keysHeld.add(key);
    }
    if (e.code === 'Space') {
      e.preventDefault();
      setAutoSpin(!state.autoSpin);
    } else if (key === 'r') {
      resetCameraView();
    } else if (key === '1') {
      document.getElementById('view-front').click();
    } else if (key === '2') {
      document.getElementById('view-back').click();
    } else if (key === '3') {
      document.getElementById('view-angle').click();
    } else if (key === '4') {
      document.getElementById('view-detail').click();
    }
  });

  window.addEventListener('keyup', (e) => {
    keysHeld.delete(e.key.toLowerCase());
  });

  // --- Resize Handling ---
  function handleResize() {
    const parent = canvas.parentElement;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w <= 0 || h <= 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    const dpr = renderer.getPixelRatio();
    bgUniforms.uResolution.value.set(w * dpr, h * dpr);
  }
  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(handleResize).observe(canvas.parentElement);
  }
  handleResize();

  // --- Render Loop ---
  let lastTime = performance.now();
  function renderFrame(includeBackground) {
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    if (includeBackground) {
      renderer.render(bgScene, bgCamera);
      renderer.clearDepth();
    }
    renderer.render(scene, camera);
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) * 0.001, 0.05);
    lastTime = now;

    if (keysHeld.size > 0) {
      const moveSpeed = camCtrl.distance * 0.55 * dt;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      if (keysHeld.has('a') || keysHeld.has('arrowleft')) camCtrl.goalTarget.addScaledVector(right, -moveSpeed);
      if (keysHeld.has('d') || keysHeld.has('arrowright')) camCtrl.goalTarget.addScaledVector(right, moveSpeed);
      if (keysHeld.has('w') || keysHeld.has('arrowup')) camCtrl.goalTarget.addScaledVector(up, moveSpeed);
      if (keysHeld.has('s') || keysHeld.has('arrowdown')) camCtrl.goalTarget.addScaledVector(up, -moveSpeed);
      if (keysHeld.has('q')) camCtrl.goalDistance = THREE.MathUtils.clamp(camCtrl.goalDistance * (1 + 1.2 * dt), 3.5, 65);
      if (keysHeld.has('e')) camCtrl.goalDistance = THREE.MathUtils.clamp(camCtrl.goalDistance * (1 - 1.2 * dt), 3.5, 65);
    }

    if (state.autoSpin && !camCtrl.dragging) {
      camCtrl.goalYaw += dt * 0.45;
    }

    const ease = 1.0 - Math.pow(0.001, dt);
    camCtrl.yaw += (camCtrl.goalYaw - camCtrl.yaw) * ease;
    camCtrl.pitch += (camCtrl.goalPitch - camCtrl.pitch) * ease;
    camCtrl.distance += (camCtrl.goalDistance - camCtrl.distance) * ease;
    camCtrl.target.lerp(camCtrl.goalTarget, ease);

    updateCameraPosition();
    renderFrame(true);
  }
  requestAnimationFrame(animate);

  // =========================================================================
  // PRODUCT SWITCHER (LANYARD vs T-SHIRT)
  // =========================================================================
  const lanyardArtPanel = document.getElementById('lanyard-artwork-panel');
  const tshirtArtPanel = document.getElementById('tshirt-artwork-panel');
  const lanyardHwPanel = document.getElementById('lanyard-hardware-panel');
  const tshirtTrimPanel = document.getElementById('tshirt-trim-panel');
  const viewDetailBtn = document.getElementById('view-detail');

  function setProductMode(product) {
    state.product = product;
    document.querySelectorAll('[data-product]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.product === product);
    });

    const isShirt = product === 'tshirt';
    lanyardArtPanel.classList.toggle('is-hidden', isShirt);
    tshirtArtPanel.classList.toggle('is-hidden', !isShirt);
    lanyardHwPanel.classList.toggle('is-hidden', isShirt);
    tshirtTrimPanel.classList.toggle('is-hidden', !isShirt);

    const spec = LANYARD_WIDTH_SPECS[state.lanyardWidth] || LANYARD_WIDTH_SPECS['075'];
    specBadge.textContent = isShirt ? 'T-Shirt GLB' : `32.0" × ${spec.inches}`;
    brandSubtitle.textContent = isShirt ? 'Cotton Jersey · Front & Back' : 'Blender GLB · Reversible';
    glbSourceHint.textContent = isShirt ? 'Clo3D / GLB' : 'Blender 5.2';
    viewDetailBtn.textContent = isShirt ? 'Chest Detail' : 'Clasp Detail';

    loadProductModel(product);
    resetCameraView();
  }

  document.querySelectorAll('[data-product]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.product !== state.product) {
        setProductMode(btn.dataset.product);
      }
    });
  });

  document.querySelectorAll('[data-lanyard-width]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextW = btn.dataset.lanyardWidth;
      if (nextW === state.lanyardWidth) return;
      state.lanyardWidth = nextW;
      updateLanyardWidthUI();
      if (state.product === 'lanyard') {
        loadProductModel('lanyard');
      }
    });
  });

  // Initial model load
  updateLanyardWidthUI();
  loadProductModel('lanyard');

  // --- Studio Tabs & Collapsible Sidebar ---
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('is-active', p.id === `tab-${target}`);
      });
    });
  });

  const toggleSidebarBtn = document.getElementById('toggle-sidebar');
  toggleSidebarBtn.addEventListener('click', () => {
    const collapsed = sidebar.classList.toggle('is-collapsed');
    toggleSidebarBtn.textContent = collapsed ? 'Show Panel' : 'Hide Panel';
  });

  const toolOrbitBtn = document.getElementById('tool-orbit');
  const toolPanBtn = document.getElementById('tool-pan');
  function setNavTool(tool) {
    state.navTool = tool;
    toolOrbitBtn.classList.toggle('is-active', tool === 'orbit');
    toolPanBtn.classList.toggle('is-active', tool === 'pan');
    canvas.classList.toggle('is-pan-mode', tool === 'pan');
  }
  toolOrbitBtn.addEventListener('click', () => setNavTool('orbit'));
  toolPanBtn.addEventListener('click', () => setNavTool('pan'));

  // --- Dropper Mode Toggle ---
  const contPanel = document.getElementById('dropper-continuous-panel');
  const sepPanel = document.getElementById('dropper-separate-panel');

  document.querySelectorAll('[data-dropper-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dropperMode = btn.dataset.dropperMode;
      document.querySelectorAll('[data-dropper-mode]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      contPanel.classList.toggle('is-hidden', state.dropperMode !== 'continuous');
      sepPanel.classList.toggle('is-hidden', state.dropperMode !== 'separate');
      applyDropperMaterials();
    });
  });

  // =========================================================================
  // FILE UPLOAD HELPERS (LANYARD + T-SHIRT)
  // =========================================================================
  const frontPreview = document.getElementById('front-preview');
  const backPreview = document.getElementById('back-preview');
  const bottomPreview = document.getElementById('bottom-preview');
  const bottomFrontPreview = document.getElementById('bottom-front-preview');
  const bottomBackPreview = document.getElementById('bottom-back-preview');
  const shirtFrontPreview = document.getElementById('shirt-front-preview');
  const shirtBackPreview = document.getElementById('shirt-back-preview');

  const frontMeta = document.getElementById('front-meta');
  const backMeta = document.getElementById('back-meta');
  const bottomMeta = document.getElementById('bottom-meta');
  const bottomFrontMeta = document.getElementById('bottom-front-meta');
  const bottomBackMeta = document.getElementById('bottom-back-meta');
  const shirtFrontMeta = document.getElementById('shirt-front-meta');
  const shirtBackMeta = document.getElementById('shirt-back-meta');

  frontPreview.src = frontSample.dataUrl;
  backPreview.src = backSample.dataUrl;
  bottomPreview.src = dropperContSample.dataUrl;
  bottomFrontPreview.src = dropperFrontSample.dataUrl;
  bottomBackPreview.src = dropperBackSample.dataUrl;
  shirtFrontPreview.src = shirtFrontSample.dataUrl;
  shirtBackPreview.src = shirtBackSample.dataUrl;

  function applyTextureFromFile(file, slot) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const metaText = `${img.naturalWidth} × ${img.naturalHeight} px`;

        if (slot === 'shirt-front') {
          shirtFrontSource = img;
          shirtFrontPreview.src = reader.result;
          shirtFrontMeta.textContent = metaText;
          renderShirtComposite('front');
          return;
        }
        if (slot === 'shirt-back') {
          shirtBackSource = img;
          shirtBackPreview.src = reader.result;
          shirtBackMeta.textContent = metaText;
          renderShirtComposite('back');
          return;
        }
        if (slot === 'bottom-continuous') {
          dropperContSource = img;
          bottomPreview.src = reader.result;
          bottomMeta.textContent = metaText;
          state.bottomContRotDeg = img.naturalWidth > img.naturalHeight * 1.15 ? 90 : 0;
          applyDropperMaterials();
          return;
        }

        const tex = new THREE.Texture(img);
        tex.encoding = THREE.sRGBEncoding;
        tex.flipY = false;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.needsUpdate = true;

        if (slot === 'front') {
          if (frontTex !== frontSample.tex) frontTex.dispose();
          frontTex = tex;
          frontMat.map = frontTex;
          frontMat.needsUpdate = true;
          frontPreview.src = reader.result;
          frontMeta.textContent = metaText;
          if (state.mirrorBack) {
            backPreview.src = reader.result;
            backMeta.textContent = `Mirrored (${metaText})`;
            syncMirroredBackTexture();
          } else {
            updateStrapOrientations();
          }
        } else if (slot === 'back') {
          if (backTex !== backSample.tex && backTex !== frontTex) backTex.dispose();
          backTex = tex;
          if (!state.mirrorBack) {
            backMat.map = backTex;
            backMat.needsUpdate = true;
            backPreview.src = reader.result;
            backMeta.textContent = metaText;
            updateStrapOrientations();
          }
        } else if (slot === 'bottom-front') {
          if (dropperFrontSepTex !== dropperFrontSample.tex) dropperFrontSepTex.dispose();
          dropperFrontSepTex = tex;
          bottomFrontPreview.src = reader.result;
          bottomFrontMeta.textContent = metaText;
          state.bottomFrontRotDeg = img.naturalWidth > img.naturalHeight * 1.15 ? 90 : 0;
          applyDropperMaterials();
        } else if (slot === 'bottom-back') {
          if (dropperBackSepTex !== dropperBackSample.tex) dropperBackSepTex.dispose();
          dropperBackSepTex = tex;
          bottomBackPreview.src = reader.result;
          bottomBackMeta.textContent = metaText;
          state.bottomBackRotDeg = img.naturalWidth > img.naturalHeight * 1.15 ? 90 : 0;
          applyDropperMaterials();
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function wireUpload(inputId, dropzoneId, slot) {
    const input = document.getElementById(inputId);
    const zone = document.getElementById(dropzoneId);

    input.addEventListener('change', (e) => {
      if (e.target.files[0]) applyTextureFromFile(e.target.files[0], slot);
      input.value = '';
    });

    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('is-dragover');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-dragover'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('is-dragover');
      if (e.dataTransfer.files[0]) applyTextureFromFile(e.dataTransfer.files[0], slot);
    });
  }

  wireUpload('front-file', 'front-dropzone', 'front');
  wireUpload('back-file', 'back-dropzone', 'back');
  wireUpload('bottom-file', 'bottom-dropzone', 'bottom-continuous');
  wireUpload('bottom-front-file', 'bottom-front-dropzone', 'bottom-front');
  wireUpload('bottom-back-file', 'bottom-back-dropzone', 'bottom-back');
  wireUpload('shirt-front-file', 'shirt-front-dropzone', 'shirt-front');
  wireUpload('shirt-back-file', 'shirt-back-dropzone', 'shirt-back');

  // Custom .GLB swap
  const glbInput = document.getElementById('glb-file');
  glbInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      gltfLoader.parse(reader.result, '', (gltf) => mountGltf(gltf, file.name, state.product));
    };
    reader.readAsArrayBuffer(file);
    glbInput.value = '';
  });
  document.getElementById('glb-reset').addEventListener('click', () => loadProductModel(state.product));

  // --- Lanyard Controls ---
  document.getElementById('front-reset').addEventListener('click', () => {
    frontTex = frontSample.tex;
    frontMat.map = frontTex;
    frontMat.needsUpdate = true;
    frontPreview.src = frontSample.dataUrl;
    frontMeta.textContent = `Sample ${frontSample.width} × ${frontSample.height} px`;
    if (state.mirrorBack) {
      backPreview.src = frontSample.dataUrl;
      backMeta.textContent = 'Mirrored from Front';
      syncMirroredBackTexture();
    } else {
      updateStrapOrientations();
    }
  });

  document.getElementById('back-reset').addEventListener('click', () => {
    document.getElementById('mirror-back').checked = false;
    state.mirrorBack = false;
    backTex = backSample.tex;
    backPreview.src = backSample.dataUrl;
    backMeta.textContent = `Sample ${backSample.width} × ${backSample.height} px`;
    syncMirroredBackTexture();
  });

  document.getElementById('front-orient').addEventListener('click', () => {
    state.frontOrient = state.frontOrient === 'outward' ? 'inward' : 'outward';
    updateStrapOrientations();
  });

  document.getElementById('back-orient').addEventListener('click', () => {
    state.backOrient = state.backOrient === 'outward' ? 'inward' : 'outward';
    updateStrapOrientations();
  });

  document.getElementById('bottom-reset').addEventListener('click', () => {
    dropperContSource = dropperContSample.source;
    bottomPreview.src = dropperContSample.dataUrl;
    bottomMeta.textContent = `Sample ${dropperContSample.width} × ${dropperContSample.height} px`;
    state.bottomContRotDeg = 0;
    applyDropperMaterials();
  });

  document.getElementById('bottom-rotate').addEventListener('click', () => {
    state.bottomContRotDeg = (state.bottomContRotDeg + 90) % 360;
    applyDropperMaterials();
  });

  document.getElementById('bottom-front-reset').addEventListener('click', () => {
    dropperFrontSepTex = dropperFrontSample.tex;
    bottomFrontPreview.src = dropperFrontSample.dataUrl;
    bottomFrontMeta.textContent = `Sample ${dropperFrontSample.width} × ${dropperFrontSample.height} px`;
    state.bottomFrontRotDeg = 0;
    applyDropperMaterials();
  });

  document.getElementById('bottom-back-reset').addEventListener('click', () => {
    dropperBackSepTex = dropperBackSample.tex;
    bottomBackPreview.src = dropperBackSample.dataUrl;
    bottomBackMeta.textContent = `Sample ${dropperBackSample.width} × ${dropperBackSample.height} px`;
    state.bottomBackRotDeg = 0;
    applyDropperMaterials();
  });

  document.getElementById('bottom-front-rotate').addEventListener('click', () => {
    state.bottomFrontRotDeg = (state.bottomFrontRotDeg + 90) % 360;
    applyDropperMaterials();
  });

  document.getElementById('bottom-back-rotate').addEventListener('click', () => {
    state.bottomBackRotDeg = (state.bottomBackRotDeg + 90) % 360;
    applyDropperMaterials();
  });

  document.getElementById('swap-dropper-sides').addEventListener('click', () => {
    const tmpT = dropperFrontSepTex;
    dropperFrontSepTex = dropperBackSepTex;
    dropperBackSepTex = tmpT;
    const tmpR = state.bottomFrontRotDeg;
    state.bottomFrontRotDeg = state.bottomBackRotDeg;
    state.bottomBackRotDeg = tmpR;
    const tmpS = bottomFrontPreview.src;
    bottomFrontPreview.src = bottomBackPreview.src;
    bottomBackPreview.src = tmpS;
    const tmpM = bottomFrontMeta.textContent;
    bottomFrontMeta.textContent = bottomBackMeta.textContent;
    bottomBackMeta.textContent = tmpM;
    applyDropperMaterials();
  });

  function swapLanyardFrontBack() {
    if (state.mirrorBack) {
      state.mirrorBack = false;
      document.getElementById('mirror-back').checked = false;
    }
    const tmpTex = frontTex;
    frontTex = backTex;
    backTex = tmpTex;
    frontMat.map = frontTex;
    backMat.map = backTex;
    frontMat.needsUpdate = true;
    backMat.needsUpdate = true;
    updateStrapOrientations();

    const tmpSrc = frontPreview.src;
    frontPreview.src = backPreview.src;
    backPreview.src = tmpSrc;
    const tmpMeta = frontMeta.textContent;
    frontMeta.textContent = backMeta.textContent;
    backMeta.textContent = tmpMeta;
  }

  function swapShirtFrontBack() {
    const tmpSrc = shirtFrontSource;
    shirtFrontSource = shirtBackSource;
    shirtBackSource = tmpSrc;

    const tmpImg = shirtFrontPreview.src;
    shirtFrontPreview.src = shirtBackPreview.src;
    shirtBackPreview.src = tmpImg;

    const tmpMeta = shirtFrontMeta.textContent;
    shirtFrontMeta.textContent = shirtBackMeta.textContent;
    shirtBackMeta.textContent = tmpMeta;

    renderShirtComposite('front');
    renderShirtComposite('back');
  }

  document.getElementById('swap-sides').addEventListener('click', swapLanyardFrontBack);
  document.getElementById('swap-shirt-sides').addEventListener('click', swapShirtFrontBack);
  document.getElementById('hud-swap-sides').addEventListener('click', () => {
    if (state.product === 'tshirt') swapShirtFrontBack();
    else swapLanyardFrontBack();
  });

  document.getElementById('mirror-back').addEventListener('change', (e) => {
    state.mirrorBack = e.target.checked;
    if (state.mirrorBack) {
      backPreview.src = frontPreview.src;
      backMeta.textContent = 'Mirrored from Front';
    } else {
      backPreview.src = backTex === backSample.tex ? backSample.dataUrl : backPreview.src;
      backMeta.textContent =
        backTex === backSample.tex
          ? `Sample ${backSample.width} × ${backSample.height} px`
          : 'Custom Back Strap';
    }
    syncMirroredBackTexture();
  });

  // --- T-Shirt Controls ---
  const shirtColorPicker = document.getElementById('shirt-color');
  const shirtHex = document.getElementById('shirt-hex');
  function setShirtColor(hex) {
    state.shirtColor = hex;
    shirtColorPicker.value = hex;
    shirtHex.textContent = hex.toUpperCase();
    updateAllShirtMaterials();
  }
  shirtColorPicker.addEventListener('input', (e) => setShirtColor(e.target.value));
  document.querySelectorAll('.shirt-swatch').forEach((btn) => {
    btn.addEventListener('click', () => setShirtColor(btn.dataset.shirtColor));
  });

  document.getElementById('shirt-front-clear').addEventListener('click', () => {
    shirtFrontSource = null;
    shirtFrontPreview.removeAttribute('src');
    shirtFrontMeta.textContent = 'No Print (Blank)';
    renderShirtComposite('front');
  });
  document.getElementById('shirt-front-reset').addEventListener('click', () => {
    shirtFrontSource = shirtFrontSample.source;
    shirtFrontPreview.src = shirtFrontSample.dataUrl;
    shirtFrontMeta.textContent = 'Sample Crest';
    renderShirtComposite('front');
  });
  document.getElementById('shirt-back-clear').addEventListener('click', () => {
    shirtBackSource = null;
    shirtBackPreview.removeAttribute('src');
    shirtBackMeta.textContent = 'No Print (Blank)';
    renderShirtComposite('back');
  });
  document.getElementById('shirt-back-reset').addEventListener('click', () => {
    shirtBackSource = shirtBackSample.source;
    shirtBackPreview.src = shirtBackSample.dataUrl;
    shirtBackMeta.textContent = 'Sample Back Print';
    renderShirtComposite('back');
  });

  const wireShirtSlider = (id, key, valId, side) => {
    document.getElementById(id).addEventListener('input', (e) => {
      state[key] = parseFloat(e.target.value);
      document.getElementById(valId).textContent = `${state[key]}%`;
      renderShirtComposite(side);
    });
  };
  wireShirtSlider('shirt-front-scale', 'shirtFrontScale', 'shirt-front-scale-val', 'front');
  wireShirtSlider('shirt-front-y', 'shirtFrontY', 'shirt-front-y-val', 'front');
  wireShirtSlider('shirt-front-x', 'shirtFrontX', 'shirt-front-x-val', 'front');
  wireShirtSlider('shirt-back-scale', 'shirtBackScale', 'shirt-back-scale-val', 'back');
  wireShirtSlider('shirt-back-y', 'shirtBackY', 'shirt-back-y-val', 'back');
  wireShirtSlider('shirt-back-x', 'shirtBackX', 'shirt-back-x-val', 'back');

  document.getElementById('shirt-match-trim').addEventListener('change', (e) => {
    state.shirtMatchTrim = e.target.checked;
    document.getElementById('shirt-custom-trim').classList.toggle('is-hidden', state.shirtMatchTrim);
    updateAllShirtMaterials();
  });
  document.getElementById('shirt-sleeve-color').addEventListener('input', (e) => {
    state.shirtSleeveColor = e.target.value;
    updateAllShirtMaterials();
  });
  document.getElementById('shirt-collar-color').addEventListener('input', (e) => {
    state.shirtCollarColor = e.target.value;
    updateAllShirtMaterials();
  });

  // --- Studio & Look Controls ---
  document.querySelectorAll('#light-preset-grid .preset-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lightPreset = btn.dataset.light;
      document.querySelectorAll('#light-preset-grid .preset-pill').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      applyLightPreset(state.lightPreset);
    });
  });

  document.getElementById('light-intensity').addEventListener('input', (e) => {
    state.exposure = parseFloat(e.target.value);
    document.getElementById('light-intensity-val').textContent = state.exposure.toFixed(2);
    renderer.toneMappingExposure = state.exposure;
  });

  document.getElementById('model-tilt').addEventListener('input', (e) => {
    state.modelTiltDeg = parseFloat(e.target.value);
    document.getElementById('model-tilt-val').textContent = `${state.modelTiltDeg}°`;
    modelRoot.rotation.z = THREE.MathUtils.degToRad(state.modelTiltDeg);
  });

  document.getElementById('fabric-roughness').addEventListener('input', (e) => {
    state.roughness = parseFloat(e.target.value);
    document.getElementById('fabric-roughness-val').textContent = state.roughness.toFixed(2);
    frontMat.roughness = state.roughness;
    backMat.roughness = state.roughness;
    dropperFrontMat.roughness = state.roughness;
    dropperBackMat.roughness = state.roughness;
    const shirtR = Math.min(0.98, state.roughness + 0.22);
    shirtFrontMat.roughness = shirtR;
    shirtBackMat.roughness = shirtR;
    shirtBaseMat.roughness = shirtR;
    shirtSleeveMat.roughness = shirtR;
    shirtCollarMat.roughness = shirtR;
  });

  document.getElementById('show-buckle').addEventListener('change', (e) => {
    state.showBuckle = e.target.checked;
    applyVisibility();
  });

  document.getElementById('show-clasp').addEventListener('change', (e) => {
    state.showClasp = e.target.checked;
    applyVisibility();
  });

  document.getElementById('buckle-color').addEventListener('change', (e) => {
    state.buckleColor = e.target.value;
    buckleMat.color.set(state.buckleColor);
  });

  // --- Backdrop & Dither Tech Controls ---
  const bgPicker = document.getElementById('bg-color');
  const bgHex = document.getElementById('bg-hex');

  function setBgColor(hex) {
    state.bgColor = hex;
    bgPicker.value = hex;
    bgHex.textContent = hex.toUpperCase();
    bgUniforms.uBaseColor.value.set(hex);
  }

  bgPicker.addEventListener('input', (e) => setBgColor(e.target.value));
  document.querySelectorAll('.swatch-btn:not(.shirt-swatch)').forEach((btn) => {
    btn.addEventListener('click', () => setBgColor(btn.dataset.color));
  });

  document.querySelectorAll('#dither-mode-grid .preset-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ditherMode = parseInt(btn.dataset.dither, 10);
      document.querySelectorAll('#dither-mode-grid .preset-pill').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      bgUniforms.uMode.value = state.ditherMode;
    });
  });

  document.getElementById('dither-scale').addEventListener('input', (e) => {
    state.ditherScale = parseFloat(e.target.value);
    document.getElementById('dither-scale-val').textContent = `${state.ditherScale.toFixed(1)}×`;
    bgUniforms.uScale.value = state.ditherScale;
  });

  document.getElementById('dither-strength').addEventListener('input', (e) => {
    state.ditherStrength = parseFloat(e.target.value);
    document.getElementById('dither-strength-val').textContent = state.ditherStrength.toFixed(2);
    bgUniforms.uStrength.value = state.ditherStrength;
  });

  // --- Camera Preset & Snapshot Toolbar ---
  const spinBtn = document.getElementById('toggle-spin');
  function setAutoSpin(enabled) {
    state.autoSpin = enabled;
    spinBtn.textContent = `Auto-Spin: ${enabled ? 'On' : 'Off'}`;
    spinBtn.classList.toggle('is-active', enabled);
  }

  spinBtn.addEventListener('click', () => setAutoSpin(!state.autoSpin));

  document.getElementById('view-front').addEventListener('click', () => {
    setAutoSpin(false);
    const f = getDefaultFrame();
    camCtrl.goalYaw = 0;
    camCtrl.goalPitch = 0.04;
    camCtrl.goalDistance = f.dist;
    camCtrl.goalTarget.set(0, f.ty, 0);
  });

  document.getElementById('view-back').addEventListener('click', () => {
    setAutoSpin(false);
    const f = getDefaultFrame();
    camCtrl.goalYaw = Math.PI;
    camCtrl.goalPitch = 0.04;
    camCtrl.goalDistance = f.dist;
    camCtrl.goalTarget.set(0, f.ty, 0);
  });

  document.getElementById('view-angle').addEventListener('click', () => {
    setAutoSpin(false);
    const f = getDefaultFrame();
    camCtrl.goalYaw = 0.42;
    camCtrl.goalPitch = 0.1;
    camCtrl.goalDistance = f.dist;
    camCtrl.goalTarget.set(0, f.ty, 0);
  });

  document.getElementById('view-detail').addEventListener('click', () => {
    setAutoSpin(false);
    camCtrl.goalYaw = state.product === 'tshirt' ? 0.12 : 0.34;
    camCtrl.goalPitch = state.product === 'tshirt' ? 0.04 : -0.04;
    camCtrl.goalDistance = state.product === 'tshirt' ? 13.5 : 10.5;
    camCtrl.goalTarget.copy(detailFocusPoint);
  });

  document.getElementById('reset-cam').addEventListener('click', resetCameraView);

  function downloadSnapshot(transparent) {
    renderFrame(!transparent);
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const prefix = state.product === 'tshirt' ? 'tshirt' : 'lanyard-32x0.75';
    link.download = `${prefix}-${transparent ? 'transparent' : 'mockup'}-${stamp}.png`;
    link.href = dataUrl;
    link.click();
    if (transparent) renderFrame(true);
  }

  document.getElementById('btn-snapshot').addEventListener('click', () => downloadSnapshot(false));
  document
    .getElementById('btn-snapshot-alpha')
    .addEventListener('click', () => downloadSnapshot(true));
})();
