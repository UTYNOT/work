// ------------------------
// Basic Three.js setup
// ------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 100);
camera.position.set(1.5,1.5,2);

const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('canvas-container').appendChild(renderer.domElement);

// OrbitControls for interactive rotation
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

// ------------------------
// Simulation parameters
// ------------------------
const nx = 8;
const ny = 8;
const nz = 4;
let T_grid = new Array(nx*ny*nz).fill(25);
const heat_element_temp = 80;
const ambient_temp = 25;
const min_temp = 20; // Absolute minimum
const max_temp = 85; // Absolute maximum
let simulationTime = 0;
let isPaused = false;
let timeSpeed = 1;

// Heat element at the bottom (k=0 plane)
function applyHeatElement() {
    for (let i=0; i<nx; i++) {
        for (let j=0; j<ny; j++) {
            // Heat element covers center of bottom
            if (i >= nx/4 && i <= 3*nx/4 && j >= ny/4 && j <= 3*ny/4) {
                T_grid[i*ny*nz + j*nz + 0] = heat_element_temp;
            }
        }
    }
}

// Initialize with heat element
applyHeatElement();

// Sensor points: 8x8x4 = 256 points
const sensor_nx = 8, sensor_ny = 8, sensor_nz = 4;
const sensors = [];
for(let i=0;i<sensor_nx;i++){
    for(let j=0;j<sensor_ny;j++){
        for(let k=0;k<sensor_nz;k++){
            sensors.push({
                x: 0.1 + 0.8*i/(sensor_nx-1),
                y: 0.1 + 0.8*j/(sensor_ny-1),
                z: 0.1 + 0.8*k/(sensor_nz-1),
                temp: 25
            });
        }
    }
}

// ------------------------
// Cube points for temperature visualization
// ------------------------
const cubeGroup = new THREE.Group();
scene.add(cubeGroup);

const positions = new Float32Array(nx*ny*nz*3);
const cubeScale = 2.0; // Make cube 2x bigger
for(let i=0;i<nx;i++){
    for(let j=0;j<ny;j++){
        for(let k=0;k<nz;k++){
            let idx = 3*(i*ny*nz + j*nz + k);
            positions[idx] = (i/(nx-1)) * cubeScale;
            positions[idx+1] = (j/(ny-1)) * cubeScale;
            positions[idx+2] = (k/(nz-1)) * cubeScale;
        }
    }
}

const colors = new Float32Array(nx*ny*nz*3);
const pointsGeometry = new THREE.BufferGeometry();
pointsGeometry.setAttribute('position', new THREE.BufferAttribute(positions,3));
pointsGeometry.setAttribute('color', new THREE.BufferAttribute(colors,3));
const pointsMaterial = new THREE.PointsMaterial({vertexColors:true, size:0.08}); // Larger points
const pointsMesh = new THREE.Points(pointsGeometry, pointsMaterial);
cubeGroup.add(pointsMesh);

// Cube wireframe
const cubeWireframe = new THREE.BoxGeometry(cubeScale, cubeScale, cubeScale);
const cubeEdges = new THREE.EdgesGeometry(cubeWireframe);
const cubeLines = new THREE.LineSegments(cubeEdges, new THREE.LineBasicMaterial({color:0xffffff, linewidth: 2}));
cubeLines.position.set(cubeScale/2, cubeScale/2, cubeScale/2);
cubeGroup.add(cubeLines);

// Add gradient volume boxes to fill space
const volumeBoxes = [];
for(let i=0; i<nx-1; i++){
    for(let j=0; j<ny-1; j++){
        for(let k=0; k<nz-1; k++){
            const boxGeom = new THREE.BoxGeometry(
                cubeScale/(nx-1) * 0.95,
                cubeScale/(ny-1) * 0.95,
                cubeScale/(nz-1) * 0.95
            );
            const boxMat = new THREE.MeshBasicMaterial({
                vertexColors: false,
                transparent: true,
                opacity: 0.3,
                side: THREE.DoubleSide
            });
            const box = new THREE.Mesh(boxGeom, boxMat);
            box.position.set(
                (i + 0.5) * cubeScale / (nx-1),
                (j + 0.5) * cubeScale / (ny-1),
                (k + 0.5) * cubeScale / (nz-1)
            );
            box.userData = {i, j, k};
            cubeGroup.add(box);
            volumeBoxes.push(box);
        }
    }
}

// Update sensor positions to match new scale
const sensorPositions = new Float32Array(sensors.length*3);
for(let i=0;i<sensors.length;i++){
    sensorPositions[3*i] = sensors[i].x * cubeScale;
    sensorPositions[3*i+1] = sensors[i].y * cubeScale;
    sensorPositions[3*i+2] = sensors[i].z * cubeScale;
}

// Sensor points mesh
const sensorGeometry = new THREE.BufferGeometry();
sensorGeometry.setAttribute('position', new THREE.BufferAttribute(sensorPositions,3));
const sensorColors = new Float32Array(sensors.length*3);
sensorGeometry.setAttribute('color', new THREE.BufferAttribute(sensorColors,3));
const sensorMaterial = new THREE.PointsMaterial({vertexColors:true, size:0.05});
const sensorPoints = new THREE.Points(sensorGeometry, sensorMaterial);
scene.add(sensorPoints);

// ------------------------
// Simple heat diffusion
// ------------------------
const alpha = 0.15; // Further increased for much faster visible heat flow

function updateHeat(){
    if (isPaused) return;
    
    const T_new = T_grid.slice();
    
    // Apply heat diffusion equation with proper FEA-style approach
    for(let i=1;i<nx-1;i++){
        for(let j=1;j<ny-1;j++){
            for(let k=1;k<nz-1;k++){
                let idx = i*ny*nz + j*nz + k;
                
                // Get all 6 neighbors for finite difference
                const T_xp = T_grid[(i+1)*ny*nz + j*nz + k];
                const T_xm = T_grid[(i-1)*ny*nz + j*nz + k];
                const T_yp = T_grid[i*ny*nz + (j+1)*nz + k];
                const T_ym = T_grid[i*ny*nz + (j-1)*nz + k];
                const T_zp = T_grid[i*ny*nz + j*nz + (k+1)];
                const T_zm = T_grid[i*ny*nz + j*nz + (k-1)];
                
                // 3D Heat equation with proper Laplacian
                const laplacian = (T_xp + T_xm + T_yp + T_ym + T_zp + T_zm - 6*T_grid[idx]);
                T_new[idx] = T_grid[idx] + alpha * laplacian;
                
                // Clamp to prevent numerical instability
                T_new[idx] = Math.max(min_temp, Math.min(max_temp, T_new[idx]));
            }
        }
    }
    
    // Apply boundary conditions
    // Sides and top are at ambient temperature
    for(let i=0;i<nx;i++){
        for(let j=0;j<ny;j++){
            for(let k=0;k<nz;k++){
                // All edges except bottom center (where heater is)
                if(i===0||i===nx-1||j===0||j===ny-1||k===nz-1){
                    T_new[i*ny*nz + j*nz + k] = ambient_temp;
                }
            }
        }
    }
    
    T_grid = T_new;
    applyHeatElement();
    simulationTime += timeSpeed;
}

// Smooth trilinear interpolation for volume boxes (FEA-style)
function interpolateTemp(i, j, k, di, dj, dk) {
    const i1 = Math.floor(i);
    const j1 = Math.floor(j);
    const k1 = Math.floor(k);
    const i2 = Math.min(i1 + 1, nx - 1);
    const j2 = Math.min(j1 + 1, ny - 1);
    const k2 = Math.min(k1 + 1, nz - 1);
    
    if (i1 < 0 || j1 < 0 || k1 < 0 || i1 >= nx || j1 >= ny || k1 >= nz) {
        return ambient_temp;
    }
    
    // Fractional parts for interpolation
    const fx = i - i1;
    const fy = j - j1;
    const fz = k - k1;
    
    // Trilinear interpolation using all 8 corners
    const c000 = T_grid[i1*ny*nz + j1*nz + k1];
    const c100 = T_grid[i2*ny*nz + j1*nz + k1];
    const c010 = T_grid[i1*ny*nz + j2*nz + k1];
    const c110 = T_grid[i2*ny*nz + j2*nz + k1];
    const c001 = T_grid[i1*ny*nz + j1*nz + k2];
    const c101 = T_grid[i2*ny*nz + j1*nz + k2];
    const c011 = T_grid[i1*ny*nz + j2*nz + k2];
    const c111 = T_grid[i2*ny*nz + j2*nz + k2];
    
    // Interpolate along x
    const c00 = c000 * (1 - fx) + c100 * fx;
    const c01 = c001 * (1 - fx) + c101 * fx;
    const c10 = c010 * (1 - fx) + c110 * fx;
    const c11 = c011 * (1 - fx) + c111 * fx;
    
    // Interpolate along y
    const c0 = c00 * (1 - fy) + c10 * fy;
    const c1 = c01 * (1 - fy) + c11 * fy;
    
    // Interpolate along z
    return c0 * (1 - fz) + c1 * fz;
}

// ------------------------
// UI Controls
// ------------------------
const timeDisplay = document.getElementById('time-display');
const speedSlider = document.getElementById('speed-slider');
const speedValue = document.getElementById('speed-value');
const pauseBtn = document.getElementById('pause-btn');
const resetBtn = document.getElementById('reset-btn');

speedSlider.addEventListener('input', (e) => {
    timeSpeed = parseFloat(e.target.value);
    speedValue.textContent = timeSpeed.toFixed(1) + 'x';
});

pauseBtn.addEventListener('click', () => {
    isPaused = !isPaused;
    pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';
});

resetBtn.addEventListener('click', () => {
    T_grid.fill(25);
    applyHeatElement();
    simulationTime = 0;
    isPaused = false;
    pauseBtn.textContent = 'Pause';
});

// ------------------------
// Animation loop
// ------------------------
function animate(){
    requestAnimationFrame(animate);
    updateHeat();

    // Update time display
    timeDisplay.textContent = `Time: ${(simulationTime/10).toFixed(1)}s`;

    // Update cube colors
    for(let i=0;i<nx*ny*nz;i++){
        const c = tempToColor(T_grid[i]);
        colors[3*i] = c[0];
        colors[3*i+1] = c[1];
        colors[3*i+2] = c[2];
    }
    pointsGeometry.attributes.color.needsUpdate = true;

    // Update volume boxes with smooth FEA-style interpolation
    volumeBoxes.forEach(box => {
        const {i, j, k} = box.userData;
        
        // Calculate position in grid coordinates
        const gi = i + 0.5;
        const gj = j + 0.5;
        const gk = k + 0.5;
        
        // Use trilinear interpolation for smooth gradient
        const avgTemp = interpolateTemp(gi, gj, gk, 0, 0, 0);
        const c = tempToColor(avgTemp);
        box.material.color.setRGB(c[0], c[1], c[2]);
    });

    // Update sensor colors
    for(let i=0;i<sensors.length;i++){
        const si = Math.min(Math.floor(sensors[i].x*(nx-1)), nx-1);
        const sj = Math.min(Math.floor(sensors[i].y*(ny-1)), ny-1);
        const sk = Math.min(Math.floor(sensors[i].z*(nz-1)), nz-1);
        const idx = si*ny*nz + sj*nz + sk;
        const temp = T_grid[idx];
        sensors[i].temp = temp;
        const c = tempToColor(temp);
        sensorColors[3*i] = c[0];
        sensorColors[3*i+1] = c[1];
        sensorColors[3*i+2] = c[2];
    }
    sensorGeometry.attributes.color.needsUpdate = true;

    controls.update();
    renderer.render(scene, camera);
}

animate();

console.log('Heat simulation started!');
console.log('Grid size:', nx, 'x', ny, 'x', nz, '=', nx*ny*nz, 'points');
console.log('Cube scale:', cubeScale);
console.log('Alpha (diffusivity):', alpha);
console.log('Temperature range:', min_temp, '°C to', max_temp, '°C');
console.log('Using FEA-style trilinear interpolation for smooth gradients');

// ------------------------
// Handle window resize
// ------------------------
window.addEventListener('resize', ()=>{
    camera.aspect = window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
