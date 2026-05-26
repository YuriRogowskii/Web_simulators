const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const ui = document.getElementById('ui');
        const winnerText = document.getElementById('winnerText');
        const WIDTH = 1080; const HEIGHT = 1920; const TILE_SIZE = 60;
        const FINISH_Y = HEIGHT - TILE_SIZE * 2; const PRESS_TIME = 20000;
        let squares = []; let obstacles = []; let isGameOver = false; let animationId;
        let startTime = 0; let prensaY = 0; let lastAlarmSecond = 0; let turboLevel = 0;

        // --- SISTEMA DE ÁUDIO 8-BIT RETRÔ ---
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
            bounce: function() { this.playTone(Math.random() * 200 + 600, 'square', 0.08, 0.004); },
            die: function() { this.playTone(150, 'sawtooth', 0.6, 0.04, true); },
            win: function() { if (audioCtx.state === 'suspended') audioCtx.resume(); let now = audioCtx.currentTime; [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => { let osc = audioCtx.createOscillator(); let gain = audioCtx.createGain(); osc.type = 'square'; osc.frequency.value = freq; gain.gain.setValueAtTime(0.02, now + i*0.12); gain.gain.exponentialRampToValueAtTime(0.005, now + i*0.12 + 0.1); osc.connect(gain); gain.connect(audioCtx.destination); osc.start(now + i*0.12); osc.stop(now + i*0.12 + 0.15); }); },
            alarm: function() { this.playTone(400, 'square', 0.15, 0.02); },
            turbo: function() { this.playTone(800, 'sawtooth', 0.3, 0.03); setTimeout(() => this.playTone(1200, 'sawtooth', 0.4, 0.03), 150); }
        };
        const bgm = { notes: [261.63, 392.00, 329.63, 523.25, 261.63, 392.00, 329.63, 523.25, 220.00, 329.63, 261.63, 440.00, 220.00, 329.63, 261.63, 440.00, 174.61, 261.63, 220.00, 349.23, 174.61, 261.63, 220.00, 349.23, 196.00, 293.66, 246.94, 392.00, 196.00, 293.66, 246.94, 392.00], bass: [65.41, 55.00, 43.65, 49.00], step: 0, isPlaying: false, intervalId: null, start: function(interval = 125) { if (this.isPlaying) return; this.isPlaying = true; this.step = 0; this.intervalId = setInterval(() => { if (audioCtx.state === 'suspended' || isGameOver) return; let arpFreq = this.notes[this.step % 32] * (turboLevel === 3 ? 3 : turboLevel === 2 ? 2 : turboLevel === 1 ? 1.5 : 1); let bassFreq = this.bass[Math.floor((this.step % 32) / 8)]; sfx.playTone(arpFreq, 'square', 0.08, 0.012); if (this.step % 2 === 0) sfx.playTone(bassFreq, 'sawtooth', 0.12, 0.025); this.step++; }, interval); }, stop: function() { this.isPlaying = false; clearInterval(this.intervalId); }, restartFast: function(interval) { this.stop(); this.start(interval); } };

        const status_dos_personagens = { "Azul": { nome: "Azul", cor_tintura: "#3399ff" }, "Vermelho": { nome: "Vermelho", cor_tintura: "#ff3333" }, "Verde": { nome: "Verde", cor_tintura: "#33ff66" }, "Roxo": { nome: "Roxo", cor_tintura: "#9933ff" } };
        function drawBeveledTile(x, y, w, h, baseColor = null) { ctx.fillStyle = baseColor ? "#000" : "#151322"; ctx.fillRect(x, y, w, h); let inset = 4; let innerX = x + inset; let innerY = y + inset; let innerW = w - inset * 2; let innerH = h - inset * 2; ctx.fillStyle = baseColor ? "rgba(255,255,255,0.4)" : "#b9b9c8"; ctx.beginPath(); ctx.moveTo(innerX, innerY); ctx.lineTo(innerX + innerW, innerY); ctx.lineTo(innerX + innerW - inset, innerY + inset); ctx.lineTo(innerX + inset, innerY + inset); ctx.lineTo(innerX + inset, innerY + innerH - inset); ctx.lineTo(innerX, innerY + innerH); ctx.fill(); ctx.fillStyle = baseColor ? "rgba(0,0,0,0.4)" : "#616174"; ctx.beginPath(); ctx.moveTo(innerX + innerW, innerY + innerH); ctx.lineTo(innerX, innerY + innerH); ctx.lineTo(innerX + inset, innerY + innerH - inset); ctx.lineTo(innerX + innerW - inset, innerY + innerH - inset); ctx.lineTo(innerX + innerW - inset, innerY + inset); ctx.lineTo(innerX + innerW, innerY); ctx.fill(); ctx.fillStyle = baseColor ? baseColor : "#8b8b9c"; ctx.fillRect(innerX + inset, innerY + inset, innerW - inset * 2, innerH - inset * 2); }

        class Square {
            constructor(x, y, size, cor_escolhida) { this.x = x; this.y = y; this.size = size; let info = status_dos_personagens[cor_escolhida]; this.nome_do_monstro = info.nome; this.cor_tintura = info.cor_tintura; this.esta_morto = false; this.speed = 6.8; this.trail = []; this.lastBounceSnd = 0; let dirX = (Math.random() * 2) - 1; let dirY = Math.random() * 0.5 + 0.8; let length = Math.sqrt(dirX * dirX + dirY * dirY); this.dirX = dirX / length; this.dirY = dirY / length; }
            update(stepMult = 1) { if (this.esta_morto) return; this.x += this.dirX * this.speed * stepMult; this.y += this.dirY * this.speed * stepMult; if (this.x < 0) { this.x = 0; this.dirX *= -1; this.applyJitter(); sfx.bounce(); } else if (this.x + this.size > WIDTH) { this.x = WIDTH - this.size; this.dirX *= -1; this.applyJitter(); sfx.bounce(); } if (this.y <= prensaY) { this.y = prensaY + 1; this.dirY = Math.abs(this.dirY); if (this.dirY < 0.6) { this.dirY = 0.8; this.normalizeDir(); } this.applyJitter(); let now = Date.now(); if (now - this.lastBounceSnd > 150) { sfx.bounce(); this.lastBounceSnd = now; } } if (this.y + this.size >= FINISH_Y) { this.esta_morto = true; endGame(this); } this.preventLock(); }
            preventLock() { let changed = false; if (Math.abs(this.dirY) < 0.15) { this.dirY = this.dirY >= 0 ? 0.2 : -0.2; changed = true; } if (Math.abs(this.dirX) < 0.15) { this.dirX = this.dirX >= 0 ? 0.2 : -0.2; changed = true; } if(changed) this.normalizeDir(); }
            applyJitter() { let angle = Math.atan2(this.dirY, this.dirX); angle += (Math.random() - 0.5) * 0.15; this.dirX = Math.cos(angle); this.dirY = Math.sin(angle); }
            normalizeDir() { let len = Math.sqrt(this.dirX*this.dirX + this.dirY*this.dirY); this.dirX /= len; this.dirY /= len; }
            draw() { if (this.esta_morto) { ctx.fillStyle = this.cor_tintura; ctx.fillRect(this.x, this.y + this.size - 10, this.size, 10); return; } if (Math.random() > 0.5) { this.trail.push({x: this.x, y: this.y}); if (this.trail.length > 8) this.trail.shift(); } this.trail.forEach((pos, i) => { ctx.globalAlpha = (i / this.trail.length) * 0.4; ctx.fillStyle = this.cor_tintura; let scale = 0.5 + (i / this.trail.length) * 0.5; let offset = (this.size - (this.size * scale)) / 2; ctx.fillRect(pos.x + offset, pos.y + offset, this.size * scale, this.size * scale); }); ctx.globalAlpha = 1.0; drawBeveledTile(this.x, this.y, this.size, this.size, this.cor_tintura); ctx.fillStyle = "#000"; let eyeW = this.size * 0.15; let eyeH = this.size * 0.15; let eyeY = this.size * 0.3; ctx.fillRect(this.x + this.size * 0.25, this.y + eyeY, eyeW, eyeH); ctx.fillRect(this.x + this.size * 0.60, this.y + eyeY, eyeW, eyeH); ctx.fillStyle = "#fff"; ctx.fillRect(this.x + this.size * 0.25 + 2, this.y + eyeY + 2, eyeW*0.4, eyeH*0.4); ctx.fillRect(this.x + this.size * 0.60 + 2, this.y + eyeY + 2, eyeW*0.4, eyeH*0.4); ctx.fillStyle = "#000"; let mouthW = this.size * 0.45; let mouthH = this.size * 0.08; ctx.fillRect(this.x + this.size * 0.275, this.y + this.size * 0.65, mouthW, mouthH); }
        }
        class Obstacle { constructor(x, y, w, h) { this.x = x; this.y = y; this.w = w; this.h = h; } draw() { let cols = this.w / TILE_SIZE; let rows = this.h / TILE_SIZE; for(let i=0; i<cols; i++) { for(let j=0; j<rows; j++) { drawBeveledTile(this.x + i*TILE_SIZE, this.y + j*TILE_SIZE, TILE_SIZE, TILE_SIZE); } } } }
        function resolveWallBounce(sq, rect) { let sqCX = sq.x + sq.size / 2; let sqCY = sq.y + sq.size / 2; let rectCX = rect.x + rect.w / 2; let rectCY = rect.y + rect.h / 2; let dx = sqCX - rectCX; let dy = sqCY - rectCY; let combineHalfWidths = sq.size / 2 + rect.w / 2; let combineHalfHeights = sq.size / 2 + rect.h / 2; if (Math.abs(dx) < combineHalfWidths && Math.abs(dy) < combineHalfHeights) { let overlapX = combineHalfWidths - Math.abs(dx); let overlapY = combineHalfHeights - Math.abs(dy); if (overlapX < overlapY) { if (dx > 0) sq.x += overlapX; else sq.x -= overlapX; sq.dirX *= -1; } else { if (dy > 0) sq.y += overlapY; else sq.y -= overlapY; sq.dirY *= -1; } sq.applyJitter(); let now = Date.now(); if (now - sq.lastBounceSnd > 100) { sfx.bounce(); sq.lastBounceSnd = now; } } }
        function resolveSquareBounce(sq1, sq2) { let dx = (sq1.x + sq1.size/2) - (sq2.x + sq2.size/2); let dy = (sq1.y + sq1.size/2) - (sq2.y + sq2.size/2); let combineHalfWidths = sq1.size; if (Math.abs(dx) < combineHalfWidths && Math.abs(dy) < combineHalfWidths) { let overlapX = combineHalfWidths - Math.abs(dx); let overlapY = combineHalfWidths - Math.abs(dy); if (overlapX < overlapY) { if (dx > 0) { sq1.x += overlapX/2; sq2.x -= overlapX/2; } else { sq1.x -= overlapX/2; sq2.x += overlapX/2; } let temp = sq1.dirX; sq1.dirX = sq2.dirX; sq2.dirX = temp; } else { if (dy > 0) { sq1.y += overlapY/2; sq2.y -= overlapY/2; } else { sq1.y -= overlapY/2; sq2.y += overlapY/2; } let temp = sq1.dirY; sq1.dirY = sq2.dirY; sq2.dirY = temp; } sq1.applyJitter(); sq2.applyJitter(); let now = Date.now(); if (now - sq1.lastBounceSnd > 100) { sfx.bounce(); sq1.lastBounceSnd = now; } } }
        
        function generateLevel() {
            obstacles = []; const cols = Math.floor(WIDTH / TILE_SIZE); const rows = Math.floor(HEIGHT / TILE_SIZE);
            for (let r = 0; r < rows; r++) { obstacles.push(new Obstacle(0, r * TILE_SIZE, TILE_SIZE, TILE_SIZE)); obstacles.push(new Obstacle((cols - 1) * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE)); }
            for (let c = 1; c < cols - 1; c++) { obstacles.push(new Obstacle(c * TILE_SIZE, 0, TILE_SIZE, TILE_SIZE)); }
            let phase = Math.random() * Math.PI * 2; let freq = 0.3 + Math.random() * 0.2;
            
            for (let r = 4; r < rows - 4; r += 3) {
                let centerGap = Math.floor((cols / 2) + Math.sin(r * freq + phase) * (cols / 2.5));
                centerGap = Math.max(1, Math.min(cols - 5, centerGap));
                let gapWidth = 2; let secondGap = Math.random() > 0.5 ? Math.floor(Math.random() * (cols - 7)) + 1 : -10;
                if (Math.abs(centerGap - secondGap) < 6) secondGap = -10;
                for (let c = 1; c < cols - 1; c++) {
                    let isMainGap = c >= centerGap && c <= centerGap + gapWidth;
                    let isSecondGap = c >= secondGap && c <= secondGap + gapWidth;
                    if (!isMainGap && !isSecondGap) { obstacles.push(new Obstacle(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE)); }
                }
                if (r > 6 && r + 1 < rows - 4) {
                    for (let c = 2; c < cols - 2; c++) { if (Math.random() > 0.90) { obstacles.push(new Obstacle(c * TILE_SIZE, (r + 1) * TILE_SIZE, TILE_SIZE, TILE_SIZE)); } }
                }
            }
        }
        function drawFinishLine() { let lineH = TILE_SIZE * 2; let sqSize = 30; ctx.fillStyle = "#ffcc00"; ctx.fillRect(0, FINISH_Y, WIDTH, 10); for (let i = 0; i < WIDTH; i += sqSize) { for (let j = 10; j < lineH; j += sqSize) { if ((Math.floor(i / sqSize) + Math.floor(j / sqSize)) % 2 === 0) ctx.fillStyle = "#ffffff"; else ctx.fillStyle = "#000000"; ctx.fillRect(i, FINISH_Y + j, sqSize, sqSize); } } }
        
        function drawPrensaUI() { 
            let elapsed = Date.now() - startTime;
            ctx.fillStyle = "#ffffff"; ctx.font = "bold 35px 'Courier New'"; ctx.textAlign = "center";
            
            // Exibição do Cronômetro Geral da Partida
            let totalSegs = (elapsed / 1000).toFixed(1);
            ctx.fillText(`TEMPO: ${totalSegs}s`, WIDTH/2, 50);

            if (turboLevel === 3) {
                ctx.fillStyle = "#ff00ff";
                ctx.font = "bold 45px 'Courier New'";
                ctx.fillText("!!!! MEGA TURBO 8X !!!!", WIDTH/2, 110);
            } else if (turboLevel === 2) {
                ctx.fillStyle = "#ff3333";
                ctx.font = "bold 45px 'Courier New'";
                ctx.fillText("!!! SUPER TURBO 4X !!!", WIDTH/2, 110);
            } else if (turboLevel === 1) {
                ctx.fillStyle = "#ffcc00";
                ctx.font = "bold 45px 'Courier New'";
                ctx.fillText("!! TURBO VELOCIDADE 2X !!", WIDTH/2, 110);
            } else {
                let left = Math.max(0, PRESS_TIME - elapsed);
                if (left > 0 && !isGameOver) {
                    let segs = Math.ceil(left/1000);
                    ctx.fillText(`A PRENSA DESCE EM: ${segs}s`, WIDTH/2, 100);
                    if (segs <= 3 && segs > 0 && segs !== lastAlarmSecond) { sfx.alarm(); lastAlarmSecond = segs; }
                } else if (prensaY > 0 && !isGameOver) {
                    ctx.fillStyle = "#ff3333";
                    ctx.fillText(`PONTES ESTREITAS!`, WIDTH/2, 100);
                }
            }
        }
        function drawPrensa() { if (prensaY > 0) { ctx.fillStyle = "#111111"; ctx.fillRect(0, 0, WIDTH, prensaY); let tapeH = 20; for(let i=0; i<WIDTH; i+=40) { ctx.fillStyle = (i/40)%2 === 0 ? "#ffcc00" : "#000000"; ctx.fillRect(i, prensaY - tapeH, 40, tapeH); } ctx.fillStyle = "#222222"; for(let i=0; i<WIDTH; i+=30) { ctx.beginPath(); ctx.moveTo(i, prensaY); ctx.lineTo(i + 15, prensaY + 20); ctx.lineTo(i + 30, prensaY); ctx.fill(); } } }
        function initSquares() { let size = 45; let spacing = WIDTH / 5; squares = [ new Square(spacing * 1 - size/2, 100, size, "Azul"), new Square(spacing * 2 - size/2, 100, size, "Vermelho"), new Square(spacing * 3 - size/2, 100, size, "Verde"), new Square(spacing * 4 - size/2, 100, size, "Roxo") ]; }
        function startGame() { if (audioCtx.state === 'suspended') audioCtx.resume(); ui.classList.remove('visible'); isGameOver = false; prensaY = 0; lastAlarmSecond = 0; turboLevel = 0; startTime = Date.now(); initSquares(); generateLevel(); bgm.start(125); if (animationId) cancelAnimationFrame(animationId); gameLoop(); }
        function endGame(winner) { if (isGameOver) return; isGameOver = true; bgm.stop(); if (winner) { sfx.win(); winnerText.style.color = winner.cor_tintura; winnerText.innerText = `${winner.nome_do_monstro} Venceu!`; } ui.classList.add('visible'); }
        
        function gameLoop() { 
            ctx.fillStyle = '#242234'; ctx.fillRect(0, 0, WIDTH, HEIGHT); 
            drawFinishLine(); 
            obstacles.forEach(obs => obs.draw()); 
            
            if (!isGameOver) { 
                let elapsed = Date.now() - startTime; 
                
                // Ativação do modo Turbo aos 30, 45 e 60 segundos
                if (elapsed >= 60000 && turboLevel < 3) {
                    turboLevel = 3;
                    sfx.turbo();
                    squares.forEach(sq => sq.speed = 54.4); // 8x
                    bgm.restartFast(35);
                } else if (elapsed >= 45000 && turboLevel < 2) {
                    turboLevel = 2;
                    sfx.turbo();
                    squares.forEach(sq => sq.speed = 27.2); // 4x
                    bgm.restartFast(50);
                } else if (elapsed >= 30000 && turboLevel < 1) {
                    turboLevel = 1;
                    sfx.turbo();
                    squares.forEach(sq => sq.speed = 13.6); // 2x
                    bgm.restartFast(75);
                }

                if (elapsed > PRESS_TIME) { 
                    // Encontra a maior altura (menor Y) entre os quadrados vivos para não esmagar ninguém
                    let highestY = HEIGHT;
                    squares.forEach(sq => { if(!sq.esta_morto && sq.y < highestY) highestY = sq.y; });
                    
                    // Deixa 1 quadrado exato de folga (45px) para não colar e parar antes de esmagar
                    if (prensaY + 45 < highestY) {
                        prensaY += 1.2; 
                    }
                } 
                
                // SISTEMA DE SUB-PASSOS (Física perfeita mesmo em velocidade super alta)
                let physicsSteps = 1;
                if (turboLevel === 1) physicsSteps = 2;
                if (turboLevel === 2) physicsSteps = 4;
                if (turboLevel === 3) physicsSteps = 8;
                let stepMult = 1 / physicsSteps;

                for (let s = 0; s < physicsSteps; s++) {
                    squares.forEach(sq => { if (!sq.esta_morto) sq.update(stepMult); }); 
                    
                    for (let i = 0; i < squares.length; i++) { 
                        for (let j = i + 1; j < squares.length; j++) { 
                            if(!squares[i].esta_morto && !squares[j].esta_morto) resolveSquareBounce(squares[i], squares[j]); 
                        } 
                    } 
                    
                    squares.forEach(sq => { 
                        if(sq.esta_morto) return; 
                        obstacles.forEach(obs => { 
                            if (Math.abs(sq.y - obs.y) < TILE_SIZE * 2 && Math.abs(sq.x - obs.x) < TILE_SIZE * 2) resolveWallBounce(sq, obs); 
                        }); 
                    }); 
                }
            } 
            
            squares.forEach(sq => sq.draw()); 
            drawPrensa(); 
            drawPrensaUI(); 
            animationId = requestAnimationFrame(gameLoop); 
        }