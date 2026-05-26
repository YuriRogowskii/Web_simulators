const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const ui = document.getElementById('ui');
        const hud = document.getElementById('hud');
        
        const countJumpsEl = document.getElementById('countJumps');
        const countFallsEl = document.getElementById('countFalls');

        const WIDTH = 1920; 
        const HEIGHT = 1080; 
        const GRAVITY = 0.8;
        const TERMINAL_VELOCITY = 20;

        let runners = []; 
        let platforms = []; 
        let particles = [];
        
        let isRunning = false; 
        let animationId;
        
        // Estatísticas
        let totalJumps = 0;
        let totalFalls = 0;
        let scrollSpeed = 9; // Velocidade da pista rolando para a esquerda

        // Paleta de cores Cyberpunk para os corredores
        const runnerColors = ['#ff0055', '#00f0ff', '#ffeb3b', '#39ff14', '#b026ff'];

        // --- SISTEMA DE ÁUDIO ---
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioContext();
        
        const sfx = {
            playTone: function(freq, type, duration, vol=0.1, slideTo=null) {
                if (audioCtx.state === 'suspended') audioCtx.resume();
                let osc = audioCtx.createOscillator(); let gain = audioCtx.createGain(); 
                osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
                if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + duration);
                
                gain.gain.setValueAtTime(vol, audioCtx.currentTime); 
                gain.gain.setTargetAtTime(0, audioCtx.currentTime + duration - 0.02, 0.015);
                
                osc.connect(gain); gain.connect(audioCtx.destination); 
                osc.start(); osc.stop(audioCtx.currentTime + duration);
            },
            jump: function() { this.playTone(Math.random()*200 + 400, 'square', 0.1, 0.01, 800); },
            land: function() { this.playTone(150, 'sawtooth', 0.05, 0.02); },
            fall: function() { this.playTone(200, 'sawtooth', 0.4, 0.02, 50); }
        };

        const bgm = {
            step: 0, isPlaying: false, intervalId: null,
            start: function() {
                if (this.isPlaying) return; this.isPlaying = true; this.step = 0;
                this.intervalId = setInterval(() => {
                    if (audioCtx.state === 'suspended' || !isRunning) return;
                    // Batida techno rápida para parkour
                    if (this.step % 4 === 0) sfx.playTone(60, 'sine', 0.1, 0.05, 30); // Kick
                    if (this.step % 4 === 2) sfx.playTone(800, 'noise', 0.05, 0.02); // Snare/Hat fake
                    
                    let arp = [220, 261.63, 329.63, 392, 440, 523.25][Math.floor(Math.random()*6)];
                    if (this.step % 2 !== 0) sfx.playTone(arp, 'square', 0.1, 0.01);
                    
                    this.step++;
                }, 150);
            },
            stop: function() { this.isPlaying = false; clearInterval(this.intervalId); }
        };

        // --- CLASSES ---

        class Particle {
            constructor(x, y, color) {
                this.x = x; this.y = y;
                let angle = Math.random() * Math.PI * 2;
                let speed = Math.random() * 4 + 1;
                this.vx = Math.cos(angle) * speed - (scrollSpeed * 0.5); // Fica para trás com o scroll
                this.vy = Math.sin(angle) * speed;
                this.life = 1.0;
                this.color = color;
                this.size = Math.random() * 4 + 2;
            }
            update() {
                this.x += this.vx; 
                this.vy += 0.1; // Gravidade na partícula
                this.y += this.vy;
                this.life -= 0.05;
            }
            draw() {
                if (this.life <= 0) return;
                ctx.globalAlpha = this.life; 
                ctx.fillStyle = this.color; 
                ctx.fillRect(this.x, this.y, this.size, this.size); 
                ctx.globalAlpha = 1.0;
            }
        }

        class Platform {
            constructor(x, y, w, h) {
                this.x = x; this.y = y; this.w = w; this.h = h;
                this.isPassed = false;
            }
            update() {
                this.x -= scrollSpeed; // Move para a esquerda (Ilusão de corrida)
            }
            draw() {
                // Desenha plataforma estilo Neon
                ctx.fillStyle = "#0c0d14";
                ctx.fillRect(this.x, this.y, this.w, this.h);
                
                ctx.strokeStyle = "#00f0ff";
                ctx.lineWidth = 3;
                ctx.strokeRect(this.x, this.y, this.w, this.h);
                
                // Brilho no topo
                ctx.fillStyle = "rgba(0, 240, 255, 0.2)";
                ctx.fillRect(this.x, this.y, this.w, 10);
                
                // Detalhes internos da plataforma
                ctx.strokeStyle = "rgba(0, 240, 255, 0.1)";
                ctx.lineWidth = 1;
                for(let i=20; i<this.w; i+=40) {
                    ctx.beginPath(); ctx.moveTo(this.x + i, this.y); ctx.lineTo(this.x + i, this.y + this.h); ctx.stroke();
                }
            }
        }

        class Runner {
            constructor(x, y) {
                this.x = x; 
                this.y = y;
                this.size = 25;
                
                // Cor aleatória
                this.color = runnerColors[Math.floor(Math.random() * runnerColors.length)];
                
                // FÍSICA
                this.vx = 0; // Velocidade relativa ao ecrã
                this.vy = 0;
                this.isGrounded = false;
                
                // ATRIBUTOS DE I.A. (Aqui nasce a personalidade de cada um)
                this.jumpForce = -(Math.random() * 4 + 14); // Força do salto (14 a 18)
                this.targetX = Math.random() * 300 + 300; // Posição que ele quer manter na tela (300 a 600px)
                this.runSpeed = Math.random() * 2 + 3; // Velocidade de tentar voltar ao targetX
                
                // Reflexo: Quando ele decide saltar?
                // Valores pequenos = Salta no último milissegundo (Pro)
                // Valores altos = Salta muito cedo (Medroso)
                // Valores negativos = Salta tarde demais e cai (Nabo)
                this.reflexDistance = Math.random() * 80 + (-10); 
                
                this.trail = [];
                this.state = 'RUN'; // RUN, JUMP, FALL
            }

            jump() {
                if (this.isGrounded) {
                    this.vy = this.jumpForce;
                    this.isGrounded = false;
                    this.state = 'JUMP';
                    sfx.jump();
                    for(let i=0; i<5; i++) particles.push(new Particle(this.x + this.size/2, this.y + this.size, "#fff"));
                }
            }

            updateAI() {
                // Tenta manter-se na sua zona da tela
                if (this.x < this.targetX) this.vx = this.runSpeed;
                else if (this.x > this.targetX + 50) this.vx = -this.runSpeed;
                else this.vx = 0;

                // Encontrar a plataforma em que ele está ou a próxima
                let currentPlatform = null;
                let nextPlatform = null;

                for (let p of platforms) {
                    // Está em cima ou diretamente a cair para ela?
                    if (this.x + this.size > p.x && this.x < p.x + p.w) {
                        currentPlatform = p;
                    }
                    // É a próxima plataforma à frente?
                    if (p.x > this.x + this.size) {
                        nextPlatform = p;
                        break;
                    }
                }

                if (currentPlatform && this.isGrounded) {
                    // Decisão de Salto por Abismo
                    let distanceToEdge = (currentPlatform.x + currentPlatform.w) - (this.x + this.size);
                    
                    // Se estiver a chegar à beira, SALTA!
                    if (distanceToEdge < this.reflexDistance && distanceToEdge > -10) {
                        this.jump();
                    }
                }

                // Decisão de Salto por Parede (Obstáculo alto)
                if (nextPlatform && this.isGrounded) {
                    let distanceToWall = nextPlatform.x - (this.x + this.size);
                    // Se há uma parede mesmo à frente e é mais alta que ele
                    if (distanceToWall < 60 && nextPlatform.y < this.y - 10) {
                        this.jump();
                    }
                }
            }

            updatePhysics() {
                this.vy += GRAVITY;
                if (this.vy > TERMINAL_VELOCITY) this.vy = TERMINAL_VELOCITY;

                // Move X (inclui o arrasto para trás se bater em paredes)
                this.x += this.vx;
                
                // Rasto visual
                this.trail.push({x: this.x, y: this.y});
                if (this.trail.length > 10) this.trail.shift();

                // Colisões AABB com plataformas
                this.isGrounded = false;
                this.state = 'FALL';

                for (let p of platforms) {
                    // Bounding boxes check
                    if (this.x < p.x + p.w && this.x + this.size > p.x &&
                        this.y < p.y + p.h && this.y + this.size > p.y) {
                        
                        // Detetar de que lado bateu
                        let overlapBottom = (this.y + this.size) - p.y;
                        let overlapTop = (p.y + p.h) - this.y;
                        let overlapRight = (this.x + this.size) - p.x;
                        let overlapLeft = (p.x + p.w) - this.x;

                        // Encontrar a menor sobreposição (menor overlap determina o lado da colisão)
                        let minOverlap = Math.min(overlapBottom, overlapTop, overlapRight, overlapLeft);

                        if (minOverlap === overlapBottom && this.vy >= 0) {
                            // Aterrou em cima
                            this.y = p.y - this.size;
                            this.vy = 0;
                            
                            // Se estava a cair, faz som e partículas
                            if (this.state === 'FALL' && this.vy > 5) {
                                sfx.land();
                                for(let i=0; i<3; i++) particles.push(new Particle(this.x + this.size/2, this.y + this.size, this.color));
                            }
                            
                            this.isGrounded = true;
                            this.state = 'RUN';
                        } 
                        else if (minOverlap === overlapRight) {
                            // Bateu de cara na parede à direita
                            this.x = p.x - this.size;
                            this.vx = -scrollSpeed; // É arrastado pela tela
                            // Se bater, tenta saltar desesperadamente
                            if (this.isGrounded) this.jump();
                        }
                        else if (minOverlap === overlapTop) {
                            // Bateu a cabeça por baixo
                            this.y = p.y + p.h;
                            this.vy = 0;
                        }
                    }
                }

                this.y += this.vy;

                // Se cair no abismo ou for arrastado para fora do ecrã pela esquerda
                if (this.y > HEIGHT + 100 || this.x < -100) {
                    this.die();
                }
            }

            die() {
                totalFalls++;
                countFallsEl.innerText = totalFalls;
                sfx.fall();
                
                // Explode no ar se caiu
                for(let i=0; i<15; i++) particles.push(new Particle(this.x, Math.min(this.y, HEIGHT), this.color));
                
                // "Respawn" (Nasce um novo corredor no topo esquerdo)
                Object.assign(this, new Runner(-50, -50));
                this.x = Math.random() * 200; // Nasce a chover do céu
                this.vy = Math.random() * 10;
            }

            draw() {
                // Desenhar Rasto
                this.trail.forEach((pos, i) => { 
                    ctx.globalAlpha = (i / this.trail.length) * 0.3; 
                    ctx.fillStyle = this.color; 
                    let s = this.size * 0.8;
                    let offset = (this.size - s)/2;
                    ctx.fillRect(pos.x + offset, pos.y + offset, s, s); 
                }); 
                ctx.globalAlpha = 1.0;

                // Desenhar Corpo
                ctx.fillStyle = this.color;
                ctx.fillRect(this.x, this.y, this.size, this.size);
                
                // Desenhar Olhos (Olhando para a direita)
                ctx.fillStyle = "#fff";
                let eyeS = this.size * 0.3;
                let eyeY = this.y + this.size * 0.2;
                ctx.fillRect(this.x + this.size * 0.4, eyeY, eyeS, eyeS); // Olho trás
                ctx.fillRect(this.x + this.size * 0.8, eyeY, eyeS, eyeS); // Olho frente
                
                ctx.fillStyle = "#000";
                let pupil = eyeS * 0.5;
                ctx.fillRect(this.x + this.size * 0.4 + pupil, eyeY + pupil/2, pupil, pupil);
                ctx.fillRect(this.x + this.size * 0.8 + pupil, eyeY + pupil/2, pupil, pupil);
            }
        }

        // --- SISTEMAS DO JOGO ---

        function generateInitialLevel() {
            platforms = [];
            // Plataforma base inicial segura
            platforms.push(new Platform(0, HEIGHT - 200, 1000, 300));
            generateMorePlatforms();
        }

        function generateMorePlatforms() {
            let lastP = platforms[platforms.length - 1];
            
            // Vai gerando até preencher bem para lá da margem direita do ecrã
            while (lastP.x + lastP.w < WIDTH + 1000) {
                // Lógica de Parkour Procedural (Dificuldade aleatória)
                
                let isGap = Math.random() > 0.3; // 70% de chance de ter um buraco
                let gapWidth = isGap ? Math.random() * 250 + 100 : 0; // Buraco entre 100 e 350
                
                let width = Math.random() * 400 + 150; // Plataformas entre 150 e 550 de largura
                
                // Altura da próxima plataforma (Degraus)
                let heightDiff = (Math.random() - 0.5) * 300; 
                let newY = Math.max(300, Math.min(HEIGHT - 100, lastP.y + heightDiff));

                let newX = lastP.x + lastP.w + gapWidth;
                
                platforms.push(new Platform(newX, newY, width, HEIGHT));
                lastP = platforms[platforms.length - 1];

                // Registo visual de progresso ("Saltos bem sucedidos" baseia-se em plataformas ultrapassadas)
                totalJumps++;
                countJumpsEl.innerText = totalJumps;
            }
        }

        function startGame() { 
            if (audioCtx.state === 'suspended') audioCtx.resume(); 
            ui.classList.remove('visible'); 
            hud.classList.add('visible');
            isRunning = true; 
            particles = [];
            
            totalJumps = 0;
            totalFalls = 0;
            countJumpsEl.innerText = "0";
            countFallsEl.innerText = "0";
            
            generateInitialLevel();
            
            // Criar a "Equipa" de Parkour
            runners = [];
            for(let i=0; i<15; i++) {
                runners.push(new Runner(Math.random() * 400, -200 - (Math.random()*500)));
            }
            
            bgm.start(); 
            if (animationId) cancelAnimationFrame(animationId); 
            gameLoop(); 
        }

        // --- LOOP PRINCIPAL ---
        function gameLoop() { 
            // Limpar com rasto ligeiro para blur
            ctx.fillStyle = 'rgba(11, 12, 16, 0.6)'; 
            ctx.fillRect(0, 0, WIDTH, HEIGHT); 
            
            // Fundo: Prédios/Grid Parallax muito subtil
            ctx.strokeStyle = "rgba(0, 240, 255, 0.03)"; ctx.lineWidth = 2;
            let offset = (Date.now() / 20) % 100;
            for(let i= -offset; i<WIDTH; i+=100) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,HEIGHT); ctx.stroke(); }

            if (isRunning) { 
                // Aumentar velocidade aos poucos
                scrollSpeed += 0.002;

                // Gestão de Plataformas
                for (let i = platforms.length - 1; i >= 0; i--) {
                    platforms[i].update();
                    platforms[i].draw();
                    // Limpar plataformas que já saíram do ecrã pela esquerda
                    if (platforms[i].x + platforms[i].w < -500) {
                        platforms.splice(i, 1);
                    }
                }
                
                // Gerar mais pista
                generateMorePlatforms();

                // I.A. e Física dos Corredores
                runners.forEach(r => {
                    r.updateAI();
                    r.updatePhysics();
                    r.draw();
                });
                
                // Partículas
                for(let i = particles.length - 1; i >= 0; i--) {
                    let p = particles[i];
                    p.update(); p.draw();
                    if (p.life <= 0) particles.splice(i, 1);
                }
            } 
            
            animationId = requestAnimationFrame(gameLoop); 
        }