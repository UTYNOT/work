import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.159.0/build/three.module.js';
import { OrbitControls } from './OrbitControls.js';

class HeatCube {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.cubeGroup = null;
        this.pointsGroup = null;
        this.linesGroup = null;
        this.labelsGroup = null;
        this.boundingBox = null;
        this.cubeSize = 8; // Fixed cube size
        this.heatData = [];
        this.threshold = 0;
        this.autoRotate = false;
        this.showLabels = false;
        this.showGradient = false;
        this.showPoints = true;
        this.lastUpdateTime = 0;
        this.updateInterval = 0.2;
        this.thermalDiffusivity = 0.05;
        this.simulationTime = 0;
        
        this.init();
        this.generateHeatData();
        this.createHeatCube();
        this.setupEventListeners();
        this.animate();
    }

    init() {
        // Scene setup
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a14);  // Lighter dark background for better contrast
        this.scene.fog = new THREE.Fog(0x0a0a14, 15, 60);   // Extended fog range for visibility

        // Camera setup
        this.camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.set(15, 15, 15);
        this.camera.lookAt(0, 0, 0);

        // Renderer setup
        const canvas = document.getElementById('canvas');
        this.renderer = new THREE.WebGLRenderer({ 
            canvas, 
            antialias: true,
            alpha: true 
        });
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;  // Proper gamma correction (Issue 6)
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);

        // Controls
        this.controls = new OrbitControls(this.camera, canvas);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.autoRotate = this.autoRotate;
        this.controls.autoRotateSpeed = 1.0;

        // Minimal lighting for best NEON color display
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.1);
        this.scene.add(ambientLight);

        // Add grid helper
        const gridHelper = new THREE.GridHelper(30, 30, 0xffffff, 0xffffff);
        gridHelper.position.z = 0; // Center the grid at z=0
        this.scene.add(gridHelper);

        // Handle window resize
        window.addEventListener('resize', () => this.onWindowResize());
    }

    generateHeatData() {
        this.heatData = [];
        const time = this.simulationTime;
        
        for (let x = 0; x < this.cubeSize; x++) {
            this.heatData[x] = [];
            for (let y = 0; y < this.cubeSize; y++) {
                this.heatData[x][y] = [];
                for (let z = 0; z < this.cubeSize; z++) {
                    // Normalize coordinates to [0, 1]
                    const nx = x / (this.cubeSize - 1);
                    const ny = y / (this.cubeSize - 1);
                    const nz = z / (this.cubeSize - 1);
                    
                    // Formula-based heat generation with multiple wave components
                    // Base: vertical gradient (heat rises from bottom)
                    const baseGradient = 0.3 + (1 - nz) * 0.4;
                    
                    // Radial waves from center
                    const cx = nx - 0.5;
                    const cy = ny - 0.5;
                    const radius = Math.sqrt(cx * cx + cy * cy);
                    const radialWave = Math.sin(radius * 8 - time * 0.5) * 0.15;
                    
                    // Vertical waves
                    const verticalWave = Math.sin(nz * 6 - time * 0.3) * 0.1;
                    
                    // Spiral pattern
                    const angle = Math.atan2(cy, cx);
                    const spiralWave = Math.sin(angle * 3 + nz * 5 - time * 0.4) * 0.12;
                    
                    // Pulsing center hotspot
                    const centerDist = Math.sqrt(cx * cx + cy * cy + (nz - 0.5) * (nz - 0.5));
                    const hotspot = Math.exp(-centerDist * 8) * Math.sin(time * 0.8) * 0.2;
                    
                    // Combine all components
                    let heatValue = baseGradient + radialWave + verticalWave + spiralWave + hotspot;
                    
                    // Add corner heat sources that pulse
                    const corners = [
                        [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
                        [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]
                    ];
                    corners.forEach(([kx, ky, kz]) => {
                        const dx = nx - kx;
                        const dy = ny - ky;
                        const dz = nz - kz;
                        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
                        heatValue += Math.exp(-dist * 12) * Math.sin(time * 0.6 + kx + ky + kz) * 0.15;
                    });
                    
                    // Clamp to valid range [0, 1], then apply power curve to boost bright values
                    let clampedValue = Math.max(0, Math.min(1, heatValue));
                    // Power curve: boosts mid-range values toward brighter end (issue 7)
                    // Makes reds/yellows appear more often, reducing gray mid-range clustering
                    this.heatData[x][y][z] = Math.pow(clampedValue, 0.7);
                }
            }
        }
        
        console.log('Heat data generated using mathematical formulas');
    }

    getHeatColor(value) {
        // Vibrant Blue -> Cyan -> Green -> Yellow -> Red
        const colors = [
            new THREE.Color().setHSL(0.60, 1.0, 0.65), // Bright Vibrant Blue
            new THREE.Color().setHSL(0.50, 1.0, 0.60), // Bright Cyan
            new THREE.Color().setHSL(0.33, 1.0, 0.65), // Bright Green
            new THREE.Color().setHSL(0.16, 1.0, 0.65), // Bright Yellow
            new THREE.Color().setHSL(0.00, 1.0, 0.65)  // Bright Vibrant Red
        ];

        const scaledValue = value * (colors.length - 1);
        const index = Math.floor(scaledValue);
        const nextIndex = Math.min(index + 1, colors.length - 1);
        const t = scaledValue - index;

        return new THREE.Color().lerpColors(colors[index], colors[nextIndex], t);
    }

    createTemperatureLabel(position, temperature) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = 128;
        canvas.height = 64;

        context.fillStyle = 'rgba(0, 0, 0, 0.7)';
        context.fillRect(0, 0, canvas.width, canvas.height);

        context.font = 'Bold 20px Arial';
        context.fillStyle = 'white';
        context.textAlign = 'center';
        context.fillText(`${(temperature * 100).toFixed(0)}°C`, 64, 35);

        const texture = new THREE.CanvasTexture(canvas);
        const material = new THREE.SpriteMaterial({ 
            map: texture,
            transparent: true
        });
        const sprite = new THREE.Sprite(material);
        sprite.position.copy(position);
        sprite.scale.set(1, 0.5, 1);
        
        return sprite;
    }

    createGradientLine(pos1, pos2, color1, color2) {
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array([
            pos1.x, pos1.y, pos1.z,
            pos2.x, pos2.y, pos2.z
        ]);
        const colors = new Float32Array([
            color1.r, color1.g, color1.b,
            color2.r, color2.g, color2.b
        ]);

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const material = new THREE.LineBasicMaterial({ 
            vertexColors: true,
            transparent: true,
            opacity: 1, // Made extremely subtle
            linewidth: 1
        });

        return new THREE.Line(geometry, material);
    }

    createVolumetricBox(position, size, heatValue1, heatValue2, heatValue3, heatValue4) {
        const avgHeat = (heatValue1 + heatValue2 + heatValue3 + heatValue4) / 4;
        const color = this.getHeatColor(avgHeat);
        
        const geometry = new THREE.BoxGeometry(size, size, size);
        const material = new THREE.MeshPhongMaterial({
            color: color,
            transparent: true,
            opacity: 0.15 + (avgHeat * 0.2), // Increased opacity for better visibility
            emissive: color,
            emissiveIntensity: avgHeat * 0.3,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        
        const box = new THREE.Mesh(geometry, material);
        box.position.copy(position);
        box.userData = { avgHeat };
        
        return box;
    }

    interpolateHeat(x, y, z, dx, dy, dz) {
        // Interpolate heat value between grid points
        const x1 = Math.floor(x);
        const y1 = Math.floor(y);
        const z1 = Math.floor(z);
        const x2 = Math.min(x1 + 1, this.cubeSize - 1);
        const y2 = Math.min(y1 + 1, this.cubeSize - 1);
        const z2 = Math.min(z1 + 1, this.cubeSize - 1);

        if (x1 < 0 || y1 < 0 || z1 < 0 || x1 >= this.cubeSize || y1 >= this.cubeSize || z1 >= this.cubeSize) {
            return 0;
        }

        const fx = x - x1;
        const fy = y - y1;
        const fz = z - z1;

        // Trilinear interpolation
        const c000 = this.heatData[x1][y1][z1];
        const c100 = this.heatData[x2][y1][z1];
        const c010 = this.heatData[x1][y2][z1];
        const c110 = this.heatData[x2][y2][z1];
        const c001 = this.heatData[x1][y1][z2];
        const c101 = this.heatData[x2][y1][z2];
        const c011 = this.heatData[x1][y2][z2];
        const c111 = this.heatData[x2][y2][z2];

        const c00 = c000 * (1 - fx) + c100 * fx;
        const c01 = c001 * (1 - fx) + c101 * fx;
        const c10 = c010 * (1 - fx) + c110 * fx;
        const c11 = c011 * (1 - fx) + c111 * fx;

        const c0 = c00 * (1 - fy) + c10 * fy;
        const c1 = c01 * (1 - fy) + c11 * fy;

        return c0 * (1 - fz) + c1 * fz;
    }

    createHeatCube() {
        // Remove existing cube
        if (this.cubeGroup) {
            this.scene.remove(this.cubeGroup);
        }
        if (this.pointsGroup) {
            this.scene.remove(this.pointsGroup);
        }
        if (this.linesGroup) {
            this.scene.remove(this.linesGroup);
        }
        if (this.labelsGroup) {
            this.scene.remove(this.labelsGroup);
        }

        this.cubeGroup = new THREE.Group();
        this.pointsGroup = new THREE.Group();
        this.linesGroup = new THREE.Group();
        this.labelsGroup = new THREE.Group();

        const spacing = 2.2;
        const spacingZ = 4.4; // 2 times spacing for double z-axis spacing (cube proportions)
        const positions = [];
        const colors = [];
        const indices = [];

        // Create simple 8x8x4 rectangular box
        for (let z = 0; z < 4; z++) {
            for (let x = 0; x < 8; x++) {
                for (let y = 0; y < 8; y++) {
                    // Map to heat data grid (8x8x8)
                    const heatX = x;
                    const heatY = y;
                    const heatZ = Math.floor((z / 4) * 8);
                    
                    const heatValue = this.heatData[heatX][heatY][heatZ];
                    
                    if (heatValue >= this.threshold) {
                        // Center the cube around origin
                        const px = (x - 3.5) * spacing;
                        const py = (y - 3.5) * spacing;
                        const pz = (z - 1.5) * spacingZ;
                        
                        positions.push(px, py, pz);
                        const c = this.getHeatColor(heatValue);
                        colors.push(c.r, c.g, c.b);
                        indices.push(heatX, heatY, heatZ);
                        
                        if (this.showLabels) {
                            const label = this.createTemperatureLabel(
                                new THREE.Vector3(px, py + 0.5, pz),
                                heatValue
                            );
                            this.labelsGroup.add(label);
                        }
                    }
                }
            }
        }

        // Create instanced cubes
        const cubeGeometry = new THREE.BoxGeometry(1.0, 1.0, 1.0);
        const cubeMaterial = new THREE.MeshBasicMaterial({
            transparent: false,
            side: THREE.FrontSide
        });
        
        let count = positions.length / 3;
        const mesh = new THREE.InstancedMesh(cubeGeometry, cubeMaterial, count);
        
        const matrix = new THREE.Matrix4();
        const color = new THREE.Color();
        
        for (let i = 0; i < count; i++) {
            matrix.setPosition(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
            mesh.setMatrixAt(i, matrix);
            
            color.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
            mesh.setColorAt(i, color);
        }
        
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
        mesh.userData.gridIndices = indices;
        this.pointsGroup.add(mesh);

        // Create filler cubes between main cubes to make the box appear denser
        const fillerPositions = [];
        const fillerColors = [];

        // Helper to push a filler at position with averaged heat
        const pushFiller = (fx, fy, fz, x, y, z, x2, y2, z2) => {
            const hz1 = Math.floor((z / 4) * 8);
            const hz2 = Math.floor((z2 / 4) * 8);
            const heat = (
                this.heatData[x][y][hz1] +
                this.heatData[x2][y][hz1] +
                this.heatData[x][y2][hz1] +
                this.heatData[x2][y2][hz1] +
                this.heatData[x][y][hz2] +
                this.heatData[x2][y][hz2] +
                this.heatData[x][y2][hz2] +
                this.heatData[x2][y2][hz2]
            ) / 8;
            if (heat >= this.threshold) {
                fillerPositions.push(fx, fy, fz);
                const fc = this.getHeatColor(heat);
                fillerColors.push(fc.r, fc.g, fc.b);
            }
        };

        // Midpoints along X between adjacent main cubes (same y,z)
        for (let z = 0; z < 4; z++) {
            for (let y = 0; y < 8; y++) {
                for (let x = 0; x < 8 - 1; x++) {
                    const px = (x - 3.5) * spacing;
                    const py = (y - 3.5) * spacing;
                    const pz = (z - 1.5) * spacingZ;
                    const pxNext = ((x + 1) - 3.5) * spacing;
                    // Halfway point
                    const fxMid = (px + pxNext) / 2;
                    pushFiller(fxMid, py, pz, x, y, z, x + 1, y, z);
                    // Quarter points (25% and 75%) to double density
                    const fxQ1 = px + (pxNext - px) * 0.25;
                    const fxQ3 = px + (pxNext - px) * 0.75;
                    pushFiller(fxQ1, py, pz, x, y, z, x + 1, y, z);
                    pushFiller(fxQ3, py, pz, x, y, z, x + 1, y, z);
                }
            }
        }

        // Midpoints along Y between adjacent main cubes (same x,z)
        for (let z = 0; z < 4; z++) {
            for (let x = 0; x < 8; x++) {
                for (let y = 0; y < 8 - 1; y++) {
                    const px = (x - 3.5) * spacing;
                    const py = (y - 3.5) * spacing;
                    const pz = (z - 1.5) * spacingZ;
                    const pyNext = ((y + 1) - 3.5) * spacing;
                    // Halfway point
                    const fyMid = (py + pyNext) / 2;
                    pushFiller(px, fyMid, pz, x, y, z, x, y + 1, z);
                    // Quarter points (25% and 75%)
                    const fyQ1 = py + (pyNext - py) * 0.25;
                    const fyQ3 = py + (pyNext - py) * 0.75;
                    pushFiller(px, fyQ1, pz, x, y, z, x, y + 1, z);
                    pushFiller(px, fyQ3, pz, x, y, z, x, y + 1, z);
                }
            }
        }

        // Midpoints along Z between adjacent main cubes (same x,y)
        for (let x = 0; x < 8; x++) {
            for (let y = 0; y < 8; y++) {
                for (let z = 0; z < 4 - 1; z++) {
                    const px = (x - 3.5) * spacing;
                    const py = (y - 3.5) * spacing;
                    const pz = (z - 1.5) * spacingZ;
                    const pzNext = ((z + 1) - 1.5) * spacingZ;
                    // Halfway point
                    const fzMid = (pz + pzNext) / 2;
                    pushFiller(px, py, fzMid, x, y, z, x, y, z + 1);
                    // Quarter points (25% and 75%)
                    const fzQ1 = pz + (pzNext - pz) * 0.25;
                    const fzQ3 = pz + (pzNext - pz) * 0.75;
                    pushFiller(px, py, fzQ1, x, y, z, x, y, z + 1);
                    pushFiller(px, py, fzQ3, x, y, z, x, y, z + 1);
                }
            }
        }

        // Centers of each cell (between x+1, y+1, z+1) to add body fillers
        for (let z = 0; z < 4 - 1; z++) {
            for (let x = 0; x < 8 - 1; x++) {
                for (let y = 0; y < 8 - 1; y++) {
                    const px = (x - 3.5) * spacing;
                    const py = (y - 3.5) * spacing;
                    const pz = (z - 1.5) * spacingZ;
                    const pxNext = ((x + 1) - 3.5) * spacing;
                    const pyNext = ((y + 1) - 3.5) * spacing;
                    const pzNext = ((z + 1) - 1.5) * spacingZ;
                    const fxMid = (px + pxNext) / 2;
                    const fyMid = (py + pyNext) / 2;
                    const fzMid = (pz + pzNext) / 2;
                    pushFiller(fxMid, fyMid, fzMid, x, y, z, x + 1, y + 1, z + 1);
                    // Add quarter-offset body fillers to double density
                    const fxQ1 = px + (pxNext - px) * 0.25;
                    const fxQ3 = px + (pxNext - px) * 0.75;
                    const fyQ1 = py + (pyNext - py) * 0.25;
                    const fyQ3 = py + (pyNext - py) * 0.75;
                    const fzQ1 = pz + (pzNext - pz) * 0.25;
                    const fzQ3 = pz + (pzNext - pz) * 0.75;
                    // Place four quarter-point centers within the cell volume
                    pushFiller(fxQ1, fyQ1, fzQ1, x, y, z, x + 1, y + 1, z + 1);
                    pushFiller(fxQ3, fyQ1, fzQ1, x, y, z, x + 1, y + 1, z + 1);
                    pushFiller(fxQ1, fyQ3, fzQ1, x, y, z, x + 1, y + 1, z + 1);
                    pushFiller(fxQ3, fyQ3, fzQ3, x, y, z, x + 1, y + 1, z + 1);
                }
            }
        }

        if (fillerPositions.length > 0) {
            const fillerGeometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
            const fillerMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, side: THREE.FrontSide });
            const fillerCount = fillerPositions.length / 3;
            const fillerMesh = new THREE.InstancedMesh(fillerGeometry, fillerMaterial, fillerCount);

            for (let i = 0; i < fillerCount; i++) {
                matrix.setPosition(fillerPositions[i * 3], fillerPositions[i * 3 + 1], fillerPositions[i * 3 + 2]);
                fillerMesh.setMatrixAt(i, matrix);
                color.setRGB(fillerColors[i * 3], fillerColors[i * 3 + 1], fillerColors[i * 3 + 2]);
                fillerMesh.setColorAt(i, color);
            }

            fillerMesh.instanceMatrix.needsUpdate = true;
            fillerMesh.instanceColor.needsUpdate = true;
            this.cubeGroup.add(fillerMesh);
        }

        this.cubeGroup.add(this.linesGroup);
        this.cubeGroup.add(this.pointsGroup);
        this.cubeGroup.add(this.labelsGroup);
        this.cubeGroup.position.set(0, 0, 0);
        this.scene.add(this.cubeGroup);
    }

    updateHeatDataLive() {
        // Regenerate heat data using formulas with updated time
        const time = this.simulationTime;
        
        for (let x = 0; x < this.cubeSize; x++) {
            for (let y = 0; y < this.cubeSize; y++) {
                for (let z = 0; z < this.cubeSize; z++) {
                    // Normalize coordinates to [0, 1]
                    const nx = x / (this.cubeSize - 1);
                    const ny = y / (this.cubeSize - 1);
                    const nz = z / (this.cubeSize - 1);
                    
                    // Dynamic formula-based heat generation
                    // Use diffusivity as a frequency modifier
                    const freq = 1 + this.thermalDiffusivity * 10;
                    
                    // Base: vertical gradient with time modulation
                    const baseGradient = 0.3 + (1 - nz) * 0.4 + Math.sin(time * 0.2) * 0.1;
                    
                    // Radial waves from center
                    const cx = nx - 0.5;
                    const cy = ny - 0.5;
                    const radius = Math.sqrt(cx * cx + cy * cy);
                    const radialWave = Math.sin(radius * 8 * freq - time * 0.5) * 0.15;
                    
                    // Vertical waves
                    const verticalWave = Math.sin(nz * 6 * freq - time * 0.3) * 0.1;
                    
                    // Spiral pattern
                    const angle = Math.atan2(cy, cx);
                    const spiralWave = Math.sin(angle * 3 + nz * 5 - time * 0.4 * freq) * 0.12;
                    
                    // Pulsing center hotspot
                    const centerDist = Math.sqrt(cx * cx + cy * cy + (nz - 0.5) * (nz - 0.5));
                    const hotspot = Math.exp(-centerDist * 8) * Math.sin(time * 0.8) * 0.2;
                    
                    // Traveling wave through z-axis
                    const travelWave = Math.sin(nz * 10 - time * freq) * 0.15;
                    
                    // Combine all components
                    let heatValue = baseGradient + radialWave + verticalWave + spiralWave + hotspot + travelWave;
                    
                    // Add corner heat sources that pulse
                    const corners = [
                        [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
                        [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]
                    ];
                    corners.forEach(([kx, ky, kz], idx) => {
                        const dx = nx - kx;
                        const dy = ny - ky;
                        const dz = nz - kz;
                        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
                        heatValue += Math.exp(-dist * 12) * Math.sin(time * 0.6 * freq + idx) * 0.15;
                    });
                    
                    // Clamp to valid range [0, 1]
                    this.heatData[x][y][z] = Math.max(0, Math.min(1, heatValue));
                }
            }
        }
    }

    updateVisualHeat() {
        // Update instanced cube colors
        if (this.pointsGroup && this.pointsGroup.children.length > 0) {
            const mesh = this.pointsGroup.children[0];
            if (mesh.isInstancedMesh) {
                const indices = mesh.userData.gridIndices;
                const color = new THREE.Color();
                for (let i = 0; i < indices.length; i += 3) {
                    const x = indices[i], y = indices[i+1], z = indices[i+2];
                    const val = this.heatData[x][y][z];
                    const c = this.getHeatColor(val);
                    color.setRGB(c.r, c.g, c.b);
                    mesh.setColorAt(i / 3, color);
                }
                mesh.instanceColor.needsUpdate = true;
            }
        }

        // Remove gradient line update - keep lines static
        // Gradient lines will only change when regenerate is clicked
    }

    setupEventListeners() {
        const toggleControlsBtn = document.getElementById('toggleControls');
        const controlsPanel = document.getElementById('controls');
        // Cube size controls removed; cube size is fixed
        const thresholdSlider = document.getElementById('threshold');
        const thresholdValue = document.getElementById('thresholdValue');
        const diffusivitySlider = document.getElementById('diffusivity');
        const diffusivityValue = document.getElementById('diffusivityValue');
        const simTimeSlider = document.getElementById('simTime');
        const simTimeValue = document.getElementById('simTimeValue');
        const regenerateBtn = document.getElementById('regenerate');
        const resetSimBtn = document.getElementById('resetSim');
        const toggleRotationBtn = document.getElementById('toggleRotation');
        const togglePointsBtn = document.getElementById('togglePoints');
        const toggleLabelsBtn = document.getElementById('toggleLabels');
        const toggleGradientBtn = document.getElementById('toggleGradient');
        // Volume toggle removed; volumetric rendering disabled

        if (toggleControlsBtn && controlsPanel) {
            toggleControlsBtn.addEventListener('click', () => {
                if (controlsPanel.style.display === 'none') {
                    controlsPanel.style.display = 'block';
                } else {
                    controlsPanel.style.display = 'none';
                }
            });
        }

        // No cube size slider; cube size remains fixed

        thresholdSlider.addEventListener('input', (e) => {
            this.threshold = parseFloat(e.target.value);
            thresholdValue.textContent = this.threshold.toFixed(2);
            this.createHeatCube();
        });

        if (diffusivitySlider) {
            diffusivitySlider.addEventListener('input', (e) => {
                this.thermalDiffusivity = parseFloat(e.target.value);
                diffusivityValue.textContent = this.thermalDiffusivity.toFixed(3);
            });
        }

        if (simTimeSlider) {
            simTimeSlider.addEventListener('input', (e) => {
                this.simulationTime = parseFloat(e.target.value);
                simTimeValue.textContent = this.simulationTime.toFixed(1);
                // Recalculate heat data based on time
                this.generateHeatData();
                for (let i = 0; i < this.simulationTime / this.updateInterval; i++) {
                    this.updateHeatDataLive();
                }
                this.updateVisualHeat();
            });
        }

        if (resetSimBtn) {
            resetSimBtn.addEventListener('click', () => {
                this.simulationTime = 0;
                if (simTimeSlider) simTimeSlider.value = 0;
                if (simTimeValue) simTimeValue.textContent = '0.0';
                this.generateHeatData();
                this.createHeatCube();
            });
        }

        regenerateBtn.addEventListener('click', () => {
            this.generateHeatData();
            this.createHeatCube();
            this.simulationTime = 0; // Reset simulation time
            this.updateTimeDisplay();
        });

        toggleRotationBtn.addEventListener('click', () => {
            this.autoRotate = !this.autoRotate;
            this.controls.autoRotate = this.autoRotate;
            toggleRotationBtn.textContent = this.autoRotate ? 'Stop Rotation' : 'Start Rotation';
        });

        togglePointsBtn.addEventListener('click', () => {
            this.showPoints = !this.showPoints;
            if (this.pointsGroup) {
                this.pointsGroup.visible = this.showPoints;
            }
            togglePointsBtn.textContent = this.showPoints ? 'Hide Points' : 'Show Points';
        });

        toggleLabelsBtn.addEventListener('click', () => {
            this.showLabels = !this.showLabels;
            if (this.labelsGroup) {
                this.labelsGroup.visible = this.showLabels;
            }
            if (this.showLabels && this.labelsGroup.children.length === 0) {
                this.createHeatCube(); // Recreate to add labels
            }
            toggleLabelsBtn.textContent = this.showLabels ? 'Hide Labels' : 'Show Labels';
        });

        toggleGradientBtn.addEventListener('click', () => {
            this.showGradient = !this.showGradient;
            this.createHeatCube();
            toggleGradientBtn.textContent = this.showGradient ? 'Hide Gradient' : 'Show Gradient';
        });

        // No volume toggle; no action required
    }

    updateTimeDisplay() {
        const simTimeValue = document.getElementById('simTimeValue');
        const simTimeSlider = document.getElementById('simTime');
        if (simTimeValue) {
            simTimeValue.textContent = `${(this.simulationTime).toFixed(1)}`;
        }
        if (simTimeSlider) {
            simTimeSlider.value = this.simulationTime;
        }
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const time = Date.now() * 0.001;

        // Update heat data periodically using heat transfer equation
        if (time - this.lastUpdateTime > this.updateInterval) {
            this.updateHeatDataLive();
            this.updateVisualHeat();
            this.lastUpdateTime = time;
            this.simulationTime += this.updateInterval;
            this.updateTimeDisplay();
        }

        // Make labels face the camera
        if (this.labelsGroup) {
            this.labelsGroup.children.forEach(label => {
                label.lookAt(this.camera.position);
            });
        }

        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}

// Initialize the application
new HeatCube();
