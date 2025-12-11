import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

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
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

// ------------------------
// Simulation parameters
// ------------------------
const nx = 16;
const ny = 16;
const nz = 16;
let T_grid = new Array(nx*ny*nz).fill(25);
const heat_element_temp = 80;
const ambient_temp = 25;
let simulationTime = 0;
let isPaused = false;
let timeSpeed = 1;

// Heat element at the bottom (k=0 plane)
function applyHeatElement() {
    for (let i=0; i<nx; i++) {
        for (let j=0; j<ny; j++) {
            if (i >= nx/4 && i <= 3*nx/4 && j >= ny/4 && j <= 3*ny/4) {
                T_grid[i*ny*nz + j*nz + 0] = heat_element_temp;
            }
        }
    }
}

applyHeatElement();

// ...existing code for sensors, geometry, etc...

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

const cubeGroup = new THREE.Group();
scene.add(cubeGroup);

const positions = new Float32Array(nx*ny*nz*3);
for(let i=0;i<nx;i++){
    for(let j=0;j<ny;j++){
        for(let k=0;k<nz;k++){
            let idx = 3*(i*ny*nz + j*nz + k);
            positions[idx] = i/(nx-1);
            positions[idx+1] = j/(ny-1);
            positions[idx+2] = k/(nz-1);
        }
    }
}

const colors = new Float32Array(nx*ny*nz*3);
const pointsGeometry = new THREE.BufferGeometry();
pointsGeometry.setAttribute('position', new THREE.BufferAttribute(positions,3));
pointsGeometry.setAttribute('color', new THREE.BufferAttribute(colors,3));
const pointsMaterial = new THREE.PointsMaterial({vertexColors:true, size:0.03});
const pointsMesh = new THREE.Points(pointsGeometry, pointsMaterial);
cubeGroup.add(pointsMesh);

const cubeEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1));
const cubeLines = new THREE.LineSegments(cubeEdges, new THREE.LineBasicMaterial({color:0xffffff}));
cubeGroup.add(cubeLines);

const sensorGeometry = new THREE.BufferGeometry();
const sensorPositions = new Float32Array(sensors.length*3);
for(let i=0;i<sensors.length;i++){
    sensorPositions[3*i] = sensors[i].x;
    sensorPositions[3*i+1] = sensors[i].y;
    sensorPositions[3*i+2] = sensors[i].z;
}
sensorGeometry.setAttribute('position', new THREE.BufferAttribute(sensorPositions,3));
const sensorColors = new Float32Array(sensors.length*3);
sensorGeometry.setAttribute('color', new THREE.BufferAttribute(sensorColors,3));
const sensorMaterial = new THREE.PointsMaterial({vertexColors:true, size:0.05});
const sensorPoints = new THREE.Points(sensorGeometry, sensorMaterial);
scene.add(sensorPoints);

// ...existing code for heat diffusion...

const alpha = 0.05;
function updateHeat(){
    if (isPaused) return;
    
    const T_new = T_grid.slice();
    for(let i=1;i<nx-1;i++){
        for(let j=1;j<ny-1;j++){
            for(let k=1;k<nz-1;k++){
                let idx = i*ny*nz + j*nz + k;
                T_new[idx] = T_grid[idx] + alpha*(
                    T_grid[(i+1)*ny*nz + j*nz + k] + T_grid[(i-1)*ny*nz + j*nz + k] +
                    T_grid[i*ny*nz + (j+1)*nz + k] + T_grid[i*ny*nz + (j-1)*nz + k] +
                    T_grid[i*ny*nz + j*nz + (k+1)] + T_grid[i*ny*nz + j*nz + (k-1)] -
                    6*T_grid[idx]
                );
            }
        }
    }
    
    for(let i=0;i<nx;i++){
        for(let j=0;j<ny;j++){
            for(let k=0;k<nz;k++){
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

function tempToColor(temp){
    const t = (temp-25)/55;
    const r = Math.min(1, Math.max(0, 2*t));
    const g = Math.min(1, Math.max(0, 1-Math.abs(2*t-1)));
    const b = Math.min(1, Math.max(0, 2*(1-t)));
    return [r,g,b];
}

// ...existing code for UI and animation...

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

function animate(){
    requestAnimationFrame(animate);
    updateHeat();

    timeDisplay.textContent = `Time: ${(simulationTime/10).toFixed(1)}s`;

    for(let i=0;i<nx*ny*nz;i++){
        const c = tempToColor(T_grid[i]);
        colors[3*i] = c[0];
        colors[3*i+1] = c[1];
        colors[3*i+2] = c[2];
    }
    pointsGeometry.attributes.color.needsUpdate = true;

    for(let i=0;i<sensors.length;i++){
        const si = Math.floor(sensors[i].x*(nx-1));
        const sj = Math.floor(sensors[i].y*(ny-1));
        const sk = Math.floor(sensors[i].z*(nz-1));
        const temp = T_grid[si*ny*nz + sj*nz + sk];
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

window.addEventListener('resize', ()=>{
    camera.aspect = window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

console.log('Simulation started!');
