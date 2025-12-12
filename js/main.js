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
        this.scene.background = new THREE.Color(0x1a1a2e);
        this.scene.fog = new THREE.Fog(0x1a1a2e, 10, 50);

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
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);

        // Controls
        this.controls = new OrbitControls(this.camera, canvas);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.autoRotate = this.autoRotate;
        this.controls.autoRotateSpeed = 1.0;

        // Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(10, 10, 10);
        this.scene.add(directionalLight);

        const pointLight = new THREE.PointLight(0xffffff, 0.5);
        pointLight.position.set(-10, -10, -10);
        this.scene.add(pointLight);

        // Add grid helper
        const gridHelper = new THREE.GridHelper(30, 30, 0x444444, 0x222222);
        gridHelper.position.y = -this.cubeSize / 2 - 1;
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
                    
                    // Clamp to valid range [0, 1]
                    this.heatData[x][y][z] = Math.max(0, Math.min(1, heatValue));
                }
            }
        }
        
        console.log('Heat data generated using mathematical formulas');
    }

    getHeatColor(value) {
        // Blue -> Cyan -> Green -> Yellow -> Red
        const colors = [
            new THREE.Color(0x0000ff), // Blue
            new THREE.Color(0x00ffff), // Cyan
            new THREE.Color(0x00ff00), // Green
            new THREE.Color(0xffff00), // Yellow
            new THREE.Color(0xff0000)  // Red
        ];

        const scaledValue = value * (colors.length - 1);
        const index = Math.floor(scaledValue);
        const nextIndex = Math.min(index + 1, colors.length - 1);
        const t = scaledValue - index;

        return new THREE.Color().lerpColors(colors[index], colors[nextIndex], t);
    }

    createBoundingBox() {
        // Remove or comment out this entire method
        // No longer needed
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
            opacity: 0.02, // Made extremely subtle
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

        const spacing = 1.0;
        const halfSize = this.cubeSize / 2;
        const positions = [];
        const colors = [];
        const indices = [];
        for (let x = 0; x < this.cubeSize; x++) {
            for (let y = 0; y < this.cubeSize; y++) {
                for (let z = 0; z < this.cubeSize; z++) {
                    const heatValue = this.heatData[x][y][z];
                    if (heatValue >= this.threshold) {
                        const px = (x - halfSize + 0.5) * spacing;
                        const py = (y - halfSize + 0.5) * spacing;
                        const pz = (z - halfSize + 0.5) * spacing;
                        positions.push(px, py, pz);
                        const c = this.getHeatColor(heatValue);
                        colors.push(c.r, c.g, c.b);
                        indices.push(x, y, z);
                        // Optional labels for subset
                        if (this.showLabels && (x % 3 === 0 && y % 3 === 0 && z % 3 === 0)) {
                            const label = this.createTemperatureLabel(
                                new THREE.Vector3(px, py + 0.5, pz),
                                heatValue
                            );
                            this.labelsGroup.add(label);
                        }
                        // Optional gradient lines
                        if (this.showGradient) {
                            const neighbors = [
                                [x + 1, y, z],
                                [x, y + 1, z],
                                [x, y, z + 1]
                            ];
                            const pos1 = new THREE.Vector3(px, py, pz);
                            const col1 = this.getHeatColor(heatValue);
                            neighbors.forEach(([nx, ny, nz]) => {
                                if (nx < this.cubeSize && ny < this.cubeSize && nz < this.cubeSize) {
                                    const neighborValue = this.heatData[nx][ny][nz];
                                    if (neighborValue >= this.threshold) {
                                        const npx = (nx - halfSize + 0.5) * spacing;
                                        const npy = (ny - halfSize + 0.5) * spacing;
                                        const npz = (nz - halfSize + 0.5) * spacing;
                                        const pos2 = new THREE.Vector3(npx, npy, npz);
                                        const col2 = this.getHeatColor(neighborValue);
                                        const line = this.createGradientLine(pos1, pos2, col1, col2);
                                        this.linesGroup.add(line);
                                    }
                                }
                            });
                        }
                    }
                }
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        // Hard-edged disc texture to avoid blur
        ctx.clearRect(0,0,size,size);
        ctx.fillStyle = 'rgba(255,255,255,1)';
        ctx.beginPath();
        ctx.arc(size/2, size/2, size/2 * 0.85, 0, Math.PI*2);
        ctx.fill();
        const spriteTex = new THREE.CanvasTexture(canvas);
        const material = new THREE.PointsMaterial({
            size: 0.45,
            map: spriteTex,
            transparent: true,
            vertexColors: true,
            depthWrite: false,
            blending: THREE.NormalBlending,
            alphaTest: 0.5,
            sizeAttenuation: true
        });
        const points = new THREE.Points(geometry, material);
        points.userData.gridIndices = indices;
        this.pointsGroup.add(points);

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
        // Update point colors and positions
        if (this.pointsGroup && this.pointsGroup.children.length > 0) {
            const points = this.pointsGroup.children[0];
            const colors = points.geometry.getAttribute('color');
            const indices = points.userData.gridIndices;
            for (let i = 0; i < indices.length; i += 3) {
                const x = indices[i], y = indices[i+1], z = indices[i+2];
                const val = this.heatData[x][y][z];
                const c = this.getHeatColor(val);
                colors.setX(i/3, c.r);
                colors.setY(i/3, c.g);
                colors.setZ(i/3, c.b);
            }
            colors.needsUpdate = true;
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
