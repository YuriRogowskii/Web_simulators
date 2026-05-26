// --- VARIÁVEIS GLOBAIS ---
let scene, camera, renderer;
let shipGroup;
let engineGlow, engineLight;
let stars, spaceDust;
let asteroids = [];
let particles = [];

// Variáveis de Física da Nave
const PHYSICS = {
    velocity: new THREE.Vector3(0, 0, 0),
    angularVelocity: new THREE.Vector3(0, 0, 0),
    acceleration: 0.8,      // Força do motor principal
    turnSpeed: 0.0015,      // Força dos propulsores de manobra
    maxSpeed: 200,          // Limite de velocidade (apenas para jogabilidade)
    maxTurnSpeed: 0.05,
    damping: 0.99,          // Atrito espacial leve para ajudar na jogabilidade (Flight Assist)
    inertialDampening: true // Se falso, navegação newtoniana pura
};

// Controles do jogador
const KEYS = {
    w: false, a: false, s: false, d: false, 
    q: false, e: false, 
    space: false, shift: false, z: false
};

// --- INICIALIZAÇÃO ---
window.onload = function () {
    init();
    createEnvironment();
    createShip();
    
    document.getElementById('loading').style.opacity = 0;
    setTimeout(() => document.getElementById('loading').style.display = 'none', 500);

    // Inicia o Loop de Animação
    animate();
};

function init() {
    // Configuração Básica do Three.js
    const container = document.getElementById('canvas-container');
    
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020205); // Preto profundo
    scene.fog = new THREE.FogExp2(0x020205, 0.0001); // Neblina muito distante
    
    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 20000);
    
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Otimização para telas retina
    container.appendChild(renderer.domElement);
    
    // Luz Ambiente
    const ambientLight = new THREE.AmbientLight(0x222233);
    scene.add(ambientLight);
    
    // Eventos de Janela
    window.addEventListener('resize', onWindowResize, false);
    
    // Eventos de Teclado
    window.addEventListener('keydown', (e) => handleKey(e.code, true));
    window.addEventListener('keyup', (e) => handleKey(e.code, false));
}

function handleKey(code, isDown) {
    switch(code) {
        case 'KeyW': KEYS.w = isDown; break;
        case 'KeyS': KEYS.s = isDown; break;
        case 'KeyA': KEYS.a = isDown; break;
        case 'KeyD': KEYS.d = isDown; break;
        case 'KeyQ': KEYS.q = isDown; break;
        case 'KeyE': KEYS.e = isDown; break;
        case 'Space': KEYS.space = isDown; break;
        case 'ShiftLeft': KEYS.shift = isDown; break;
        case 'KeyZ': 
            if(isDown && !KEYS.z) { // Apenas no press down
                PHYSICS.inertialDampening = !PHYSICS.inertialDampening;
                document.getElementById('ui-damp').innerText = PHYSICS.inertialDampening ? "LIGADO" : "DESLIGADO";
                document.getElementById('ui-damp').style.color = PHYSICS.inertialDampening ? "#ffcc00" : "#ff0000";
            }
            KEYS.z = isDown; 
            break;
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- CONSTRUÇÃO DO AMBIENTE EXTRAORDINÁRIO ---
function createEnvironment() {
    // 1. Estrelas de Fundo Estáticas (Skybox procedural)
    const starGeometry = new THREE.BufferGeometry();
    const starMaterial = new THREE.PointsMaterial({
        color: 0xffffff, size: 2, sizeAttenuation: false,
        transparent: true, opacity: 0.8
    });
    
    const starVertices = [];
    for(let i = 0; i < 15000; i++) {
        const x = THREE.MathUtils.randFloatSpread(10000);
        const y = THREE.MathUtils.randFloatSpread(10000);
        const z = THREE.MathUtils.randFloatSpread(10000);
        // Remove estrelas muito perto do centro
        if(Math.abs(x) < 500 && Math.abs(y) < 500 && Math.abs(z) < 500) continue;
        starVertices.push(x, y, z);
    }
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starVertices, 3));
    stars = new THREE.Points(starGeometry, starMaterial);
    scene.add(stars);

    // 2. Poeira Espacial (Ajuda na sensação de velocidade)
    const dustGeo = new THREE.BufferGeometry();
    const dustMat = new THREE.PointsMaterial({
        color: 0x00ffff, size: 0.5, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending
    });
    const dustVerts = [];
    for(let i=0; i<3000; i++) {
        dustVerts.push(
            THREE.MathUtils.randFloatSpread(800),
            THREE.MathUtils.randFloatSpread(800),
            THREE.MathUtils.randFloatSpread(800)
        );
    }
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustVerts, 3));
    spaceDust = new THREE.Points(dustGeo, dustMat);
    scene.add(spaceDust);

    // 3. O Sol Gigante Brilhante (Longe)
    const sunGeo = new THREE.SphereGeometry(800, 64, 64);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    const sun = new THREE.Mesh(sunGeo, sunMat);
    sun.position.set(-3000, 1000, -5000);
    scene.add(sun);
    
    // Luz do sol
    const sunLight = new THREE.PointLight(0xffaa00, 2, 20000);
    sunLight.position.copy(sun.position);
    scene.add(sunLight);
    
    // Halo do sol (Glow)
    const haloGeo = new THREE.SphereGeometry(900, 32, 32);
    const haloMat = new THREE.MeshBasicMaterial({
        color: 0xff5500, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.copy(sun.position);
    scene.add(halo);

    // 4. Planeta Gasoso com Anéis
    const planetGeo = new THREE.SphereGeometry(400, 64, 64);
    const planetMat = new THREE.MeshStandardMaterial({ 
        color: 0x0044ff, roughness: 0.7, metalness: 0.1, flatShading: true 
    });
    const planet = new THREE.Mesh(planetGeo, planetMat);
    planet.position.set(1500, -200, -2000);
    scene.add(planet);

    const ringGeo = new THREE.RingGeometry(500, 800, 64);
    const ringMat = new THREE.MeshStandardMaterial({ 
        color: 0x00ffff, side: THREE.DoubleSide, transparent: true, opacity: 0.6,
        roughness: 0.5, metalness: 0.2
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2.2;
    ring.rotation.y = Math.PI / 8;
    planet.add(ring);

    // 5. Campo de Asteroides
    const rockGeo = new THREE.DodecahedronGeometry(1, 1); // Base para pedras
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.9, flatShading: true });
    
    for(let i=0; i<300; i++) {
        let size = Math.random() * 20 + 5;
        let rock = new THREE.Mesh(rockGeo, rockMat);
        
        rock.scale.set(size, size * (0.8 + Math.random()*0.4), size * (0.8 + Math.random()*0.4));
        rock.position.set(
            THREE.MathUtils.randFloatSpread(4000),
            THREE.MathUtils.randFloatSpread(1000),
            THREE.MathUtils.randFloatSpread(4000)
        );
        
        // Evitar que nasçam no meio da nave
        if(rock.position.length() < 200) rock.position.z -= 500;
        
        rock.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI);
        
        // Dados físicos do asteroide
        rock.userData = {
            rotSpeed: new THREE.Vector3(Math.random()*0.02-0.01, Math.random()*0.02-0.01, Math.random()*0.02-0.01),
            velocity: new THREE.Vector3(Math.random()*0.5-0.25, Math.random()*0.5-0.25, Math.random()*0.5-0.25)
        };
        
        scene.add(rock);
        asteroids.push(rock);
    }
}

// --- CONSTRUÇÃO DA NAVE ESPACIAL ---
function createShip() {
    shipGroup = new THREE.Group();
    
    // Geometria da Nave (Design Low-Poly Cyberpunk)
    const hullGeo = new THREE.CylinderGeometry(0.5, 2, 8, 8);
    hullGeo.rotateX(Math.PI / 2); // Aponta pro Z negativo
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.2, flatShading: true });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    shipGroup.add(hull);

    const wingGeo = new THREE.ConeGeometry(4, 4, 3);
    wingGeo.rotateX(Math.PI / 2);
    wingGeo.scale(1, 0.2, 1);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.6, roughness: 0.4 });
    const wings = new THREE.Mesh(wingGeo, wingMat);
    wings.position.set(0, -0.5, 1);
    shipGroup.add(wings);

    const cockpitGeo = new THREE.BoxGeometry(1.5, 1, 3);
    const cockpitMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, metalness: 0.9, roughness: 0.1, transparent: true, opacity: 0.8 });
    const cockpit = new THREE.Mesh(cockpitGeo, cockpitMat);
    cockpit.position.set(0, 1.2, -1);
    shipGroup.add(cockpit);

    // Motor Principal (Brilho)
    const engineGeo = new THREE.CylinderGeometry(0.8, 1.2, 1, 8);
    engineGeo.rotateX(Math.PI / 2);
    const engineMat = new THREE.MeshBasicMaterial({ color: 0x00aaff });
    const engine = new THREE.Mesh(engineGeo, engineMat);
    engine.position.set(0, 0, 4.5);
    shipGroup.add(engine);

    // Luz do Motor
    engineLight = new THREE.PointLight(0x00ffff, 0, 20); // Começa desligado
    engineLight.position.set(0, 0, 5);
    shipGroup.add(engineLight);

    // Brilho Neon Atrás
    const glowGeo = new THREE.SphereGeometry(1.5, 16, 16);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
    engineGlow = new THREE.Mesh(glowGeo, glowMat);
    engineGlow.position.set(0, 0, 5);
    shipGroup.add(engineGlow);

    scene.add(shipGroup);
}

// --- SISTEMA DE PARTÍCULAS DO MOTOR ---
class TrailParticle {
    constructor(pos, vel) {
        this.mesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.5, 0.5),
            new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })
        );
        this.mesh.position.copy(pos);
        // A partícula herda a velocidade da nave, mas é ejetada para trás
        this.velocity = vel.clone();
        
        // Espalhamento aleatório
        this.mesh.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI);
        this.life = 1.0;
        this.decay = 0.02 + Math.random() * 0.03;
        
        scene.add(this.mesh);
    }
    update() {
        this.mesh.position.add(this.velocity);
        this.mesh.scale.setScalar(this.life);
        this.mesh.material.opacity = this.life * 0.8;
        this.life -= this.decay;
    }
    isDead() {
        return this.life <= 0;
    }
    destroy() {
        scene.remove(this.mesh);
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}

// --- FÍSICA E ATUALIZAÇÃO ---
function updatePhysics(dt) {
    // 1. CÁLCULO DE ROTAÇÃO (6 GRAUS DE LIBERDADE COM QUATERNIONS)
    // Coleta inputs rotacionais
    let pitchInput = 0; // Mergulhar / Subir (X local)
    let yawInput = 0;   // Virar Esquerda / Direita (Y local)
    let rollInput = 0;  // Girar eixo Z (Z local)

    if (KEYS.w) pitchInput -= 1;
    if (KEYS.s) pitchInput += 1;
    if (KEYS.q) yawInput += 1;
    if (KEYS.e) yawInput -= 1;
    if (KEYS.a) rollInput += 1;
    if (KEYS.d) rollInput -= 1;

    // Aplica força (torque) à velocidade angular
    PHYSICS.angularVelocity.x += pitchInput * PHYSICS.turnSpeed;
    PHYSICS.angularVelocity.y += yawInput * PHYSICS.turnSpeed;
    PHYSICS.angularVelocity.z += rollInput * PHYSICS.turnSpeed;

    // Amortecimento Rotacional (Sempre ativo para a nave não ficar girando infinitamente sem controle humano, simulando fly-by-wire)
    PHYSICS.angularVelocity.multiplyScalar(0.95);

    // Limita velocidade de rotação
    PHYSICS.angularVelocity.clampLength(0, PHYSICS.maxTurnSpeed);

    // Aplica a Velocidade Angular na Rotação Atual usando Quaternions (evita Gimbal Lock)
    const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), PHYSICS.angularVelocity.x);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), PHYSICS.angularVelocity.y);
    const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1), PHYSICS.angularVelocity.z);

    // Multiplica o quaternion atual pelos quaternions de rotação
    shipGroup.quaternion.multiply(qYaw).multiply(qPitch).multiply(qRoll);

    // 2. CÁLCULO DE MOVIMENTO LINEAR (NEWTONIANO)
    // O eixo Forward (frente) no Three.js é -Z
    const forwardVector = new THREE.Vector3(0, 0, -1).applyQuaternion(shipGroup.quaternion);
    
    let isThrusting = false;
    let thrustPower = 0;

    if (KEYS.space) {
        // Acelera na direção que o nariz aponta
        PHYSICS.velocity.add(forwardVector.clone().multiplyScalar(PHYSICS.acceleration));
        isThrusting = true;
        thrustPower = 100;
    }
    if (KEYS.shift) {
        // Freio ou ré
        PHYSICS.velocity.add(forwardVector.clone().multiplyScalar(-PHYSICS.acceleration * 0.5));
        isThrusting = true;
        thrustPower = -50;
    }

    // Amortecimento Inercial (Flight Assist)
    if (PHYSICS.inertialDampening) {
        // Se ativado, a nave reduz a velocidade lentamente quando sem motor
        if (!KEYS.space && !KEYS.shift) {
            PHYSICS.velocity.multiplyScalar(PHYSICS.damping);
        }
        // Se estiver voando, amortece velocidades laterais (Drift correction) para voar mais como um avião
        const rightVector = new THREE.Vector3(1, 0, 0).applyQuaternion(shipGroup.quaternion);
        const upVector = new THREE.Vector3(0, 1, 0).applyQuaternion(shipGroup.quaternion);
        
        let driftX = PHYSICS.velocity.dot(rightVector);
        let driftY = PHYSICS.velocity.dot(upVector);
        
        // Remove parte da velocidade lateral (Drift)
        PHYSICS.velocity.sub(rightVector.multiplyScalar(driftX * 0.02));
        PHYSICS.velocity.sub(upVector.multiplyScalar(driftY * 0.02));
    }

    // Limite máximo de velocidade (evitar quebrar a simulação física com velocidades absurdas)
    if(PHYSICS.velocity.length() > PHYSICS.maxSpeed) {
        PHYSICS.velocity.setLength(PHYSICS.maxSpeed);
    }

    // APLICA VELOCIDADE NA POSIÇÃO
    shipGroup.position.add(PHYSICS.velocity);

    // 3. EFEITOS VISUAIS E PARTICULAS
    // Brilho do motor
    if (KEYS.space) {
        engineLight.intensity = 2;
        engineGlow.material.opacity = 0.8;
        
        // Gera partículas de fogo (Jogadas pra trás + inércia da nave)
        const exhaustPos = new THREE.Vector3(0, 0, 4).applyMatrix4(shipGroup.matrixWorld);
        const ejectVel = forwardVector.clone().multiplyScalar(-5).add(PHYSICS.velocity);
        
        particles.push(new TrailParticle(exhaustPos, ejectVel));
        particles.push(new TrailParticle(exhaustPos, ejectVel.clone().add(new THREE.Vector3(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5))));
    } else {
        engineLight.intensity = 0;
        engineGlow.material.opacity = Math.max(0, engineGlow.material.opacity - 0.1);
    }

    // Atualiza partículas
    for(let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        if(particles[i].isDead()) {
            particles[i].destroy();
            particles.splice(i, 1);
        }
    }

    // Move a "Poeira Espacial" para seguir a nave, criando mundo infinito aparente
    spaceDust.position.copy(shipGroup.position);

    // Atualiza Asteroides (Física Básica)
    asteroids.forEach(rock => {
        rock.rotation.x += rock.userData.rotSpeed.x;
        rock.rotation.y += rock.userData.rotSpeed.y;
        rock.rotation.z += rock.userData.rotSpeed.z;
        rock.position.add(rock.userData.velocity);
        
        // Se um asteroide ficar muito longe da nave, move ele pra frente dela (Repooling procedural)
        if(rock.position.distanceTo(shipGroup.position) > 5000) {
            const forward = new THREE.Vector3(0,0,-1).applyQuaternion(shipGroup.quaternion);
            rock.position.copy(shipGroup.position).add(forward.multiplyScalar(4000));
            rock.position.x += THREE.MathUtils.randFloatSpread(2000);
            rock.position.y += THREE.MathUtils.randFloatSpread(2000);
        }
    });

    // 4. CÂMERA DINÂMICA
    // Calcula posição ideal da câmera (Atrás e Acima da nave)
    const idealCameraOffset = new THREE.Vector3(0, 5, 20); // Z positivo é atrás da nave
    idealCameraOffset.applyQuaternion(shipGroup.quaternion);
    const idealCameraPos = shipGroup.position.clone().add(idealCameraOffset);

    // Efeito de FoV (Campo de visão) por velocidade
    const speedStr = PHYSICS.velocity.length();
    const targetFov = 70 + (speedStr / PHYSICS.maxSpeed) * 30; // FoV aumenta ao acelerar
    camera.fov += (targetFov - camera.fov) * 0.1;
    camera.updateProjectionMatrix();

    // Lerp (Interpolação suave) da câmera para a posição ideal
    camera.position.lerp(idealCameraPos, 0.1);
    
    // A câmera sempre olha para um ponto à frente da nave
    const lookAtTarget = shipGroup.position.clone().add(forwardVector.multiplyScalar(50));
    
    // Cria um quaternion para a câmera olhar para o alvo
    const targetQuat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camera.position, lookAtTarget, shipGroup.up));
    
    // Suaviza a rotação da câmera (Gera a sensação de Inércia no controle)
    camera.quaternion.slerp(targetQuat, 0.15);

    // 5. ATUALIZA HUD UI
    document.getElementById('ui-speed').innerText = speedStr.toFixed(1);
    document.getElementById('ui-thrust').innerText = thrustPower;
    document.getElementById('ui-x').innerText = shipGroup.position.x.toFixed(0);
    document.getElementById('ui-y').innerText = shipGroup.position.y.toFixed(0);
    document.getElementById('ui-z').innerText = shipGroup.position.z.toFixed(0);
}

// --- LOOP PRINCIPAL ---
let lastTime = 0;
function animate(time) {
    requestAnimationFrame(animate);

    // Calcula tempo delta (mantém física consistente independente do FPS)
    time *= 0.001; // converter para segundos
    const dt = time - lastTime;
    lastTime = time;

    updatePhysics(dt);

    renderer.render(scene, camera);
}