const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const ui = document.getElementById('ui');
        const hud = document.getElementById('hud');
        
        const countEls = {
            'vermelho': document.getElementById('count-vermelho'),
            'verde': document.getElementById('count-verde'),
            'azul': document.getElementById('count-azul')
        };
        const mainTitle = document.getElementById('mainTitle');
        const subTitle = document.querySelector('h2');

        const WIDTH = 1080; const HEIGHT = 1920; 
        const SQUARE_SIZE = 36; 
        const BASE_SPEED = 8.5; // Bem rápido para gerar muitas colisões
        const TEAM_SIZE = 40; // 40 de cada = 120 quadrados na tela!

        let squares = []; let particles = []; let obstacles = []; 
        let isGameOver = false; let animationId; let startTime = 0;

        // Regras Pedra-Papel-Tesoura
        const combatRules = {
            'vermelho': 'verde', // Vermelho ganha ao Verde
            'verde': 'azul',     // Verde ganha ao Azul
            'azul': 'vermelho'   // Azul ganha ao Vermelho
        };

        const factionColors = {
            'vermelho': '#ff3333',
            'verde': '#33ff66',
            'azul': '#3399ff'
        };

        const factionNames = {
            'vermelho': 'O FOGO',
            'verde': 'A FOLHA',
            'azul': 'A ÁGUA'
        };

        // --- SISTEMA DE ÁUDIO ---
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioContext();
        const sfx = {
            playTone: function(freq, type, duration, vol=0.1, slideDown=false) {
                if (audioCtx.state === 'suspended') audioCtx.resume();
                let osc = audioCtx.createOscillator(); let gain = audioCtx.createGain(); osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
                if (slideDown) osc.frequency.exponentialRampToValueAtTime(10, audioCtx.currentTime + duration);
                gain.gain.setValueAtTime(vol, audioCtx.currentTime); gain.gain.setTargetAtTime(0, audioCtx.currentTime + duration - 0.02, 0.015);
                osc.connect(gain); gain.connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime + duration);
            },
            bounce: function() { this.playTone(Math.random() * 300 + 800, 'sine', 0.05, 0.003); },
            convert: function(faction) { 
                // Tons diferentes dependendo de quem ganha para criar uma melodia caótica
                let f = faction === 'vermelho' ? 440 : faction === 'verde' ? 554.37 : 659.25;
                this.playTone(f, 'square', 0.1, 0.02); 
            },
            win: function() { 
                if (audioCtx.state === 'suspended') audioCtx.resume();
                let now = audioCtx.currentTime;
                [523.25, 659.25, 783.99, 1046.50, 1318.51].forEach((freq, i) => {
                    let osc = audioCtx.createOscillator(); let gain = audioCtx.createGain(); osc.type = 'square'; osc.frequency.value = freq;
                    gain.gain.setValueAtTime(0.05, now + i*0.1); gain.gain.exponentialRampToValueAtTime(0.005, now + i*0.1 + 0.2);
                    osc.connect(gain); gain.connect(audioCtx.destination); osc.start(now + i*0.1); osc.stop(now + i*0.1 + 0.3);
                });
            }
        };

        // BGM de Batalha (Épica e acelerada)
        const bgm = {
            step: 0, isPlaying: false, intervalId: null,
            start: function() {
                if (this.isPlaying) return; this.isPlaying = true; this.step = 0;
                this.intervalId = setInterval(() => {
                    if (audioCtx.state === 'suspended' || isGameOver) return;
                    let bass = [55, 55, 65.41, 73.42][Math.floor(this.step/4) % 4];
                    sfx.playTone(bass, 'sawtooth', 0.15, 0.03); // Baixo forte
                    if (this.step % 2 === 0) {
                        let arp = [220, 261.63, 329.63, 392][this.step % 4];
                        sfx.playTone(arp, 'square', 0.1, 0.01);
                    }
                    this.step++;
                }, 130);
            },
            stop: function() { this.isPlaying = false; clearInterval(this.intervalId); }
        };

        // --- DESENHO ---
        function drawBeveledTile(x, y, w, h, hexColor) { 
            ctx.fillStyle = "#000"; ctx.fillRect(x, y, w, h); 
            let inset = 3; let innerX = x + inset; let innerY = y + inset; let innerW = w - inset * 2; let innerH = h - inset * 2; 
            ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.beginPath(); ctx.moveTo(innerX, innerY); ctx.lineTo(innerX + innerW, innerY); ctx.lineTo(innerX + innerW - inset, innerY + inset); ctx.lineTo(innerX + inset, innerY + inset); ctx.lineTo(innerX + inset, innerY + innerH - inset); ctx.lineTo(innerX, innerY + innerH); ctx.fill(); 
            ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.moveTo(innerX + innerW, innerY + innerH); ctx.lineTo(innerX, innerY + innerH); ctx.lineTo(innerX + inset, innerY + innerH - inset); ctx.lineTo(innerX + innerW - inset, innerY + innerH - inset); ctx.lineTo(innerX + innerW - inset, innerY + inset); ctx.lineTo(innerX + innerW, innerY); ctx.fill(); 
            ctx.fillStyle = hexColor; ctx.fillRect(innerX + inset, innerY + inset, innerW - inset * 2, innerH - inset * 2); 
        }

        // Partículas para a conversão de cor
        class Particle {
            constructor(x, y, color) {
                this.x = x; this.y = y;
                let angle = Math.random() * Math.PI * 2;
                let speed = Math.random() * 5 + 2;
                this.vx = Math.cos(angle) * speed;
                this.vy = Math.sin(angle) * speed;
                this.life = 1.0;
                this.color = color;
                this.size = Math.random() * 6 + 4;
            }
            update() {
                this.x += this.vx; this.y += this.vy;
                this.life -= 0.03;
            }
            draw() {
                if (this.life <= 0) return;
                ctx.globalAlpha = this.life;
                ctx.fillStyle = this.color;
                ctx.fillRect(this.x, this.y, this.size, this.size);
                ctx.globalAlpha = 1.0;
            }
        }

        // --- CLASSES PRINCIPAIS ---
        class Square {
            constructor(x, y, faction) { 
                this.x = x; this.y = y; this.size = SQUARE_SIZE; 
                this.faction = faction; 
                this.color = factionColors[faction];
                this.speed = BASE_SPEED; 
                
                let angle = Math.random() * Math.PI * 2;
                this.dirX = Math.cos(angle); this.dirY = Math.sin(angle);
                this.lastBounceSnd = 0;
            }

            changeFaction(newFaction) {
                this.faction = newFaction;
                this.color = factionColors[newFaction];
                sfx.convert(newFaction);
                
                // Explode partículas
                for(let i=0; i<8; i++) {
                    particles.push(new Particle(this.x + this.size/2, this.y + this.size/2, this.color));
                }
                
                // Animação no HUD (piscar de tamanho)
                countEls[newFaction].style.transform = "scale(1.4)";
                setTimeout(() => countEls[newFaction].style.transform = "scale(1)", 100);
            }

            update(stepMult = 1) { 
                this.x += this.dirX * this.speed * stepMult; 
                this.y += this.dirY * this.speed * stepMult; 
                
                // Bordas
                if (this.x < 0) { this.x = 0; this.dirX *= -1; this.applyJitter(); } 
                else if (this.x + this.size > WIDTH) { this.x = WIDTH - this.size; this.dirX *= -1; this.applyJitter(); } 
                
                if (this.y < 120) { this.y = 120; this.dirY *= -1; this.applyJitter(); } 
                else if (this.y + this.size > HEIGHT) { this.y = HEIGHT - this.size; this.dirY *= -1; this.applyJitter(); } 
                
                this.preventLock(); 
            }

            preventLock() { 
                let changed = false; 
                if (Math.abs(this.dirY) < 0.1) { this.dirY = this.dirY >= 0 ? 0.2 : -0.2; changed = true; } 
                if (Math.abs(this.dirX) < 0.1) { this.dirX = this.dirX >= 0 ? 0.2 : -0.2; changed = true; } 
                if(changed) this.normalizeDir(); 
            }

            applyJitter(amount = 0.1) { 
                let angle = Math.atan2(this.dirY, this.dirX); 
                angle += (Math.random() - 0.5) * amount; 
                this.dirX = Math.cos(angle); this.dirY = Math.sin(angle); 
            }

            normalizeDir() { 
                let len = Math.sqrt(this.dirX*this.dirX + this.dirY*this.dirY); 
                this.dirX /= len; this.dirY /= len; 
            }

            draw() { 
                drawBeveledTile(this.x, this.y, this.size, this.size, this.color); 
                
                ctx.fillStyle = "#000"; 
                let eyeW = this.size * 0.15; let eyeH = this.size * 0.15; let eyeY = this.size * 0.3; 
                
                ctx.fillRect(this.x + this.size * 0.25, this.y + eyeY, eyeW, eyeH); 
                ctx.fillRect(this.x + this.size * 0.60, this.y + eyeY, eyeW, eyeH); 
                
                ctx.fillStyle = "#fff"; 
                ctx.fillRect(this.x + this.size * 0.25 + 1, this.y + eyeY + 1, eyeW*0.4, eyeH*0.4); 
                ctx.fillRect(this.x + this.size * 0.60 + 1, this.y + eyeY + 1, eyeW*0.4, eyeH*0.4); 
                
                ctx.fillStyle = "#000"; 
                ctx.fillRect(this.x + this.size * 0.275, this.y + this.size * 0.65, this.size * 0.45, this.size * 0.08); 
            }
        }

        class Bumper { 
            constructor(x, y, r) { this.x = x; this.y = y; this.r = r; } 
            draw() { 
                ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI*2);
                ctx.fillStyle = "#2d3042"; ctx.fill();
                ctx.lineWidth = 4; ctx.strokeStyle = "#4a4d66"; ctx.stroke();
                
                ctx.beginPath(); ctx.arc(this.x - this.r*0.3, this.y - this.r*0.3, this.r*0.2, 0, Math.PI*2);
                ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.fill();
            } 
        }

        // --- COLISÕES FÍSICAS E COMBATE ---
        function resolveBumperBounce(sq, bumper) {
            let cx = sq.x + sq.size/2; let cy = sq.y + sq.size/2;
            let dx = cx - bumper.x; let dy = cy - bumper.y;
            let dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < bumper.r + sq.size/2) {
                // Empurra para fora
                let nx = dx / dist; let ny = dy / dist;
                sq.x = bumper.x + nx * (bumper.r + sq.size/2) - sq.size/2;
                sq.y = bumper.y + ny * (bumper.r + sq.size/2) - sq.size/2;
                
                // Reflete vetor
                let dot = sq.dirX * nx + sq.dirY * ny;
                sq.dirX = sq.dirX - 2 * dot * nx;
                sq.dirY = sq.dirY - 2 * dot * ny;
                sq.applyJitter(0.1);
                
                let now = Date.now(); if (now - sq.lastBounceSnd > 50) { sfx.bounce(); sq.lastBounceSnd = now; } 
            }
        }

        function resolveSquareBounceAndCombat(sq1, sq2) { 
            let dx = (sq1.x + sq1.size/2) - (sq2.x + sq2.size/2); 
            let dy = (sq1.y + sq1.size/2) - (sq2.y + sq2.size/2); 
            let combineHalfWidths = sq1.size; 
            
            if (Math.abs(dx) < combineHalfWidths && Math.abs(dy) < combineHalfWidths) { 
                // 1. COMBATE DAS FACÇÕES (Pedra, Papel, Tesoura)
                if (sq1.faction !== sq2.faction) {
                    if (combatRules[sq1.faction] === sq2.faction) {
                        sq2.changeFaction(sq1.faction);
                    } else if (combatRules[sq2.faction] === sq1.faction) {
                        sq1.changeFaction(sq2.faction);
                    }
                }

                // 2. FÍSICA (Ressalto elástico)
                let overlapX = combineHalfWidths - Math.abs(dx); let overlapY = combineHalfWidths - Math.abs(dy); 
                if (overlapX < overlapY) { 
                    if (dx > 0) { sq1.x += overlapX/2; sq2.x -= overlapX/2; } else { sq1.x -= overlapX/2; sq2.x += overlapX/2; } 
                    let temp = sq1.dirX; sq1.dirX = sq2.dirX; sq2.dirX = temp; 
                } else { 
                    if (dy > 0) { sq1.y += overlapY/2; sq2.y -= overlapY/2; } else { sq1.y -= overlapY/2; sq2.y += overlapY/2; } 
                    let temp = sq1.dirY; sq1.dirY = sq2.dirY; sq2.dirY = temp; 
                } 
                sq1.applyJitter(0.05); sq2.applyJitter(0.05); 
            } 
        }

        // --- INICIALIZAÇÃO ---
        function generateArena() {
            obstacles = []; 
            // Colocar alguns obstáculos redondos (bumpers estilo pinball) no meio para misturar o caos
            obstacles.push(new Bumper(WIDTH/2, HEIGHT/2, 100));
            obstacles.push(new Bumper(WIDTH/4, HEIGHT/3 + 120, 60));
            obstacles.push(new Bumper(WIDTH*0.75, HEIGHT/3 + 120, 60));
            obstacles.push(new Bumper(WIDTH/4, HEIGHT*0.66 + 120, 60));
            obstacles.push(new Bumper(WIDTH*0.75, HEIGHT*0.66 + 120, 60));
        }

        function initEntities() {
            squares = [];
            let factions = ['vermelho', 'verde', 'azul'];
            
            factions.forEach(faction => {
                for(let i=0; i<TEAM_SIZE; i++) {
                    let x = Math.random() * (WIDTH - SQUARE_SIZE*2) + SQUARE_SIZE;
                    let y = Math.random() * (HEIGHT - 120 - SQUARE_SIZE*2) + 120 + SQUARE_SIZE;
                    squares.push(new Square(x, y, faction));
                }
            });
        }

        function startGame() { 
            if (audioCtx.state === 'suspended') audioCtx.resume(); 
            ui.classList.remove('visible'); 
            hud.classList.add('visible');
            isGameOver = false; 
            particles = [];
            startTime = Date.now(); 
            
            generateArena();
            initEntities();
            
            bgm.start(); 
            if (animationId) cancelAnimationFrame(animationId); 
            gameLoop(); 
        }

        function endGame(winningFaction) { 
            if (isGameOver) return; 
            isGameOver = true; 
            bgm.stop(); 
            sfx.win();
            
            hud.classList.remove('visible');
            mainTitle.innerText = "DOMÍNIO TOTAL!";
            mainTitle.style.color = factionColors[winningFaction];
            subTitle.innerText = `${factionNames[winningFaction]} VENCEU A GUERRA!`;
            subTitle.style.color = "#fff";
            document.querySelector('button').innerText = "Revanche";
            
            ui.classList.add('visible'); 
        }
        
        // --- LOOP PRINCIPAL ---
        function gameLoop() { 
            ctx.fillStyle = '#1a1924'; ctx.fillRect(0, 0, WIDTH, HEIGHT); 
            
            // Fundo Hexagonal subtil
            ctx.strokeStyle = "rgba(255,255,255,0.02)"; ctx.lineWidth = 2;
            for(let i=0; i<WIDTH; i+=100) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,HEIGHT); ctx.stroke(); }
            for(let j=0; j<HEIGHT; j+=100) { ctx.beginPath(); ctx.moveTo(0,j); ctx.lineTo(WIDTH,j); ctx.stroke(); }

            obstacles.forEach(obs => obs.draw()); 
            
            let counts = { 'vermelho': 0, 'verde': 0, 'azul': 0 };

            if (!isGameOver) { 
                let physicsSteps = 2; 
                let stepMult = 1 / physicsSteps;

                for (let s = 0; s < physicsSteps; s++) {
                    squares.forEach(sq => sq.update(stepMult)); 
                    
                    for (let i = 0; i < squares.length; i++) { 
                        for (let j = i + 1; j < squares.length; j++) { 
                            resolveSquareBounceAndCombat(squares[i], squares[j]); 
                        } 
                    } 
                    
                    squares.forEach(sq => { 
                        obstacles.forEach(obs => resolveBumperBounce(sq, obs)); 
                    }); 
                }

                // Contagens para HUD e Fim de Jogo
                squares.forEach(sq => counts[sq.faction]++);

                countEls['vermelho'].innerText = counts['vermelho'];
                countEls['verde'].innerText = counts['verde'];
                countEls['azul'].innerText = counts['azul'];

                // Condição de Vitória (Alguém chegou a 100%)
                let total = TEAM_SIZE * 3;
                if (counts['vermelho'] === total) endGame('vermelho');
                else if (counts['verde'] === total) endGame('verde');
                else if (counts['azul'] === total) endGame('azul');
            } 
            
            // Desenhar Entidades
            squares.forEach(sq => sq.draw()); 
            
            // Desenhar Partículas de Explosão
            for(let i = particles.length - 1; i >= 0; i--) {
                let p = particles[i];
                p.update();
                p.draw();
                if (p.life <= 0) particles.splice(i, 1);
            }
            
            animationId = requestAnimationFrame(gameLoop); 
        }