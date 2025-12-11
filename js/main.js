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
        this.volumeGroup = null;
        this.boundingBox = null;
        this.cubeSize = 6; // Changed from 10 to 6
        this.heatData = [];
        this.threshold = 0.5;
        this.autoRotate = false; // Changed from true to false
        this.showLabels = false;
        this.showGradient = true;
        this.showVolume = true;
        this.volumeResolution = 1.0;
        this.lastUpdateTime = 0;
        this.updateInterval = 0.2; // Increased from 0.1 to 0.2 for better performance
        this.thermalDiffusivity = 0.05; // Controls heat transfer rate
        this.simulationTime = 0; // Track total simulation time
        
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
        const initialTemp = 0.25; // All points start at 25°C (0.25 on 0-1 scale)
        const hotTemp = 0.8; // 80°C (0.8 on 0-1 scale)
        
        for (let x = 0; x < this.cubeSize; x++) {
            this.heatData[x] = [];
            for (let y = 0; y < this.cubeSize; y++) {
                this.heatData[x][y] = [];
                for (let z = 0; z < this.cubeSize; z++) {
                    // All points start at 25°C
                    this.heatData[x][y][z] = initialTemp;
                }
            }
        }
        
        // Set bottom plane (z=0) to 80°C - entire bottom is hot
        for (let x = 0; x < this.cubeSize; x++) {
            for (let y = 0; y < this.cubeSize; y++) {
                this.heatData[x][y][0] = hotTemp;
            }
        }
        
        console.log('Heat data initialized: Bottom at 80°C, rest at 25°C');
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
            opacity: 0.1, // Reduced from 0.3 to 0.1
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
            opacity: 0.08 + (avgHeat * 0.12), // Reduced opacity
            emissive: color,
            emissiveIntensity: avgHeat * 0.2, // Reduced emissive intensity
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
        if (this.volumeGroup) {
            this.scene.remove(this.volumeGroup);
            // Dispose of old geometries and materials
            this.volumeGroup.children.forEach(child => {
                if (child.geometry) child.geometry.dispose();
                if (child.material) child.material.dispose();
            });
        }

        this.cubeGroup = new THREE.Group();
        this.pointsGroup = new THREE.Group();
        this.linesGroup = new THREE.Group();
        this.labelsGroup = new THREE.Group();
        this.volumeGroup = new THREE.Group();

        const spacing = 1.0;
        const sphereGeometry = new THREE.SphereGeometry(0.15, 16, 16);

        // Create volumetric heat flow boxes with optimized spacing
        if (this.showVolume) {
            // Use larger spacing to reduce number of boxes
            for (let x = 0; x < this.cubeSize - 1; x += this.volumeResolution) {
                for (let y = 0; y < this.cubeSize - 1; y += this.volumeResolution) {
                    for (let z = 0; z < this.cubeSize - 1; z += this.volumeResolution) {
                        const h1 = this.interpolateHeat(x, y, z, 0, 0, 0);
                        const h2 = this.interpolateHeat(x + this.volumeResolution, y, z, 0, 0, 0);
                        const h3 = this.interpolateHeat(x, y + this.volumeResolution, z, 0, 0, 0);
                        const h4 = this.interpolateHeat(x, y, z + this.volumeResolution, 0, 0, 0);

                        const avgHeat = (h1 + h2 + h3 + h4) / 4;

                        if (avgHeat >= this.threshold * 0.7) { // Slightly lower threshold
                            const offsetX = (x + this.volumeResolution / 2 - this.cubeSize / 2) * spacing;
                            const offsetY = (y + this.volumeResolution / 2 - this.cubeSize / 2) * spacing;
                            const offsetZ = (z + this.volumeResolution / 2 - this.cubeSize / 2) * spacing;

                            const position = new THREE.Vector3(offsetX, offsetY, offsetZ);
                            const volumeBox = this.createVolumetricBox(
                                position, 
                                spacing * this.volumeResolution, 
                                h1, h2, h3, h4
                            );
                            this.volumeGroup.add(volumeBox);
                        }
                    }
                }
            }
        }

        // Create points and connections
        for (let x = 0; x < this.cubeSize; x++) {
            for (let y = 0; y < this.cubeSize; y++) {
                for (let z = 0; z < this.cubeSize; z++) {
                    const heatValue = this.heatData[x][y][z];
                    
                    if (heatValue >= this.threshold) {
                        const offsetX = (x - this.cubeSize / 2) * spacing;
                        const offsetY = (y - this.cubeSize / 2) * spacing;
                        const offsetZ = (z - this.cubeSize / 2) * spacing;
                        
                        const position = new THREE.Vector3(offsetX, offsetY, offsetZ);
                        const color = this.getHeatColor(heatValue);

                        // Create point sphere
                        const sphereMaterial = new THREE.MeshPhongMaterial({
                            color: color,
                            emissive: color,
                            emissiveIntensity: 0.5,
                            transparent: true,
                            opacity: 0.8
                        });
                        const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
                        sphere.position.copy(position);
                        sphere.userData = { heatValue, x, y, z };
                        this.pointsGroup.add(sphere);

                        // Create temperature label (fewer labels)
                        if (this.showLabels && (x % 3 === 0 && y % 3 === 0 && z % 3 === 0)) {
                            const label = this.createTemperatureLabel(
                                new THREE.Vector3(offsetX, offsetY + 0.5, offsetZ),
                                heatValue
                            );
                            this.labelsGroup.add(label);
                        }

                        // Create gradient connections to neighbors
                        if (this.showGradient) {
                            const neighbors = [
                                [x + 1, y, z],
                                [x, y + 1, z],
                                [x, y, z + 1]
                            ];

                            neighbors.forEach(([nx, ny, nz]) => {
                                if (nx < this.cubeSize && ny < this.cubeSize && nz < this.cubeSize) {
                                    const neighborValue = this.heatData[nx][ny][nz];
                                    if (neighborValue >= this.threshold) {
                                        const neighborPos = new THREE.Vector3(
                                            (nx - this.cubeSize / 2) * spacing,
                                            (ny - this.cubeSize / 2) * spacing,
                                            (nz - this.cubeSize / 2) * spacing
                                        );
                                        const neighborColor = this.getHeatColor(neighborValue);
                                        const line = this.createGradientLine(position, neighborPos, color, neighborColor);
                                        this.linesGroup.add(line);
                                    }
                                }
                            });
                        }
                    }
                }
            }
        }

        this.scene.add(this.volumeGroup);
        this.scene.add(this.linesGroup);
        this.scene.add(this.pointsGroup);
        this.scene.add(this.labelsGroup);
        this.scene.add(this.cubeGroup);
    }

    updateHeatDataLive() {
        // Create a copy of current heat data
        const newHeatData = [];
        
        for (let x = 0; x < this.cubeSize; x++) {
            newHeatData[x] = [];
            for (let y = 0; y < this.cubeSize; y++) {
                newHeatData[x][y] = [];
                for (let z = 0; z < this.cubeSize; z++) {
                    // Get current temperature
                    const currentTemp = this.heatData[x][y][z];
                    
                    // Get neighboring temperatures (with boundary conditions)
                    const neighbors = [
                        { dx: -1, dy: 0, dz: 0 },
                        { dx: 1, dy: 0, dz: 0 },
                        { dx: 0, dy: -1, dz: 0 },
                        { dx: 0, dy: 1, dz: 0 },
                        { dx: 0, dy: 0, dz: -1 },
                        { dx: 0, dy: 0, dz: 1 }
                    ];
                    
                    let sumNeighborTemps = 0;
                    let neighborCount = 0;
                    
                    neighbors.forEach(({ dx, dy, dz }) => {
                        const nx = x + dx;
                        const ny = y + dy;
                        const nz = z + dz;
                        
                        // Check boundaries
                        if (nx >= 0 && nx < this.cubeSize &&
                            ny >= 0 && ny < this.cubeSize &&
                            nz >= 0 && nz < this.cubeSize) {
                            sumNeighborTemps += this.heatData[nx][ny][nz];
                            neighborCount++;
                        }
                    });
                    
                    // Heat diffusion equation (discrete Laplacian)
                    // dT/dt = α * ∇²T
                    // ∇²T ≈ (sum of neighbors - 6 * current) for 3D grid
                    const avgNeighborTemp = neighborCount > 0 ? sumNeighborTemps / neighborCount : currentTemp;
                    const laplacian = avgNeighborTemp - currentTemp;
                    
                    // Update temperature using heat equation
                    const deltaTemp = this.thermalDiffusivity * laplacian;
                    const newTemp = currentTemp + deltaTemp;
                    
                    // Clamp between 0 and 1
                    newHeatData[x][y][z] = Math.max(0, Math.min(1, newTemp));
                }
            }
        }
        
        // Keep bottom plane at 80°C (constant heat source)
        for (let x = 0; x < this.cubeSize; x++) {
            for (let y = 0; y < this.cubeSize; y++) {
                newHeatData[x][y][0] = 0.8; // Maintain 80°C at bottom
            }
        }
        
        // Update the heat data
        this.heatData = newHeatData;
    }

    updateVisualHeat() {
        // Update point colors and positions
        if (this.pointsGroup) {
            this.pointsGroup.children.forEach(sphere => {
                const { x, y, z } = sphere.userData;
                const newHeatValue = this.heatData[x][y][z];
                sphere.userData.heatValue = newHeatValue;
                
                // Update color
                const newColor = this.getHeatColor(newHeatValue);
                sphere.material.color.copy(newColor);
                sphere.material.emissive.copy(newColor);
            });
        }

        // Update volume boxes
        if (this.volumeGroup && this.showVolume) {
            this.volumeGroup.children.forEach(box => {
                // Recalculate average heat for the box position
                const pos = box.position;
                const spacing = 1.0;
                const x = (pos.x / spacing) + (this.cubeSize / 2);
                const y = (pos.y / spacing) + (this.cubeSize / 2);
                const z = (pos.z / spacing) + (this.cubeSize / 2);
                
                const h1 = this.interpolateHeat(x - this.volumeResolution/2, y - this.volumeResolution/2, z - this.volumeResolution/2, 0, 0, 0);
                const h2 = this.interpolateHeat(x + this.volumeResolution/2, y - this.volumeResolution/2, z - this.volumeResolution/2, 0, 0, 0);
                const h3 = this.interpolateHeat(x - this.volumeResolution/2, y + this.volumeResolution/2, z - this.volumeResolution/2, 0, 0, 0);
                const h4 = this.interpolateHeat(x - this.volumeResolution/2, y - this.volumeResolution/2, z + this.volumeResolution/2, 0, 0, 0);
                
                const avgHeat = (h1 + h2 + h3 + h4) / 4;
                box.userData.avgHeat = avgHeat;
                
                const newColor = this.getHeatColor(avgHeat);
                box.material.color.copy(newColor);
                box.material.emissive.copy(newColor);
                box.material.opacity = 0.08 + (avgHeat * 0.12);
            });
        }

        // Remove gradient line update - keep lines static
        // Gradient lines will only change when regenerate is clicked
    }

    setupEventListeners() {
        const cubeSizeSlider = document.getElementById('cubeSize');
        const cubeSizeValue = document.getElementById('cubeSizeValue');
        const thresholdSlider = document.getElementById('threshold');
        const thresholdValue = document.getElementById('thresholdValue');
        const diffusivitySlider = document.getElementById('diffusivity');
        const diffusivityValue = document.getElementById('diffusivityValue');
        const regenerateBtn = document.getElementById('regenerate');
        const toggleRotationBtn = document.getElementById('toggleRotation');
        const toggleLabelsBtn = document.getElementById('toggleLabels');
        const toggleGradientBtn = document.getElementById('toggleGradient');
        const toggleVolumeBtn = document.getElementById('toggleVolume');

        cubeSizeSlider.addEventListener('input', (e) => {
            this.cubeSize = parseInt(e.target.value);
            cubeSizeValue.textContent = this.cubeSize;
            this.generateHeatData();
            this.createHeatCube();
        });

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

        toggleVolumeBtn.addEventListener('click', () => {
            this.showVolume = !this.showVolume;
            this.createHeatCube();
            toggleVolumeBtn.textContent = this.showVolume ? 'Hide Volume' : 'Show Volume';
        });
    }

    updateTimeDisplay() {
        const timeDisplay = document.getElementById('simulation-time');
        if (timeDisplay) {
            timeDisplay.textContent = `${(this.simulationTime).toFixed(1)} seconds`;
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















new HeatCube();// Initialize the application}    }        this.renderer.render(this.scene, this.camera);        this.controls.update();        }            });                label.lookAt(this.camera.position);            this.labelsGroup.children.forEach(label => {        if (this.labelsGroup) {// Initialize the application
new HeatCube();
