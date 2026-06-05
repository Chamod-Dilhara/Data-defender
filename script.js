// ==========================================
// 1. FIREBASE CONFIGURATION
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyDgak14bQkivy8ODoUo6sstFfoBmBc03lk",
    authDomain: "datadefenderdb.firebaseapp.com",
    databaseURL: "https://datadefenderdb-default-rtdb.firebaseio.com", 
    projectId: "datadefenderdb",
    storageBucket: "datadefenderdb.firebasestorage.app",
    messagingSenderId: "402852344782",
    appId: "1:402852344782:web:f6eceb62804c5ff6ba719f"
};

firebase.initializeApp(firebaseConfig);
const database = firebase.database();

// ==========================================
// 2. GAME VARIABLES & SETUP
// ==========================================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('total-score');
const entropyElement = document.getElementById('entropy');
const gameOverScreen = document.getElementById('game-over');
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const rebootBtn = document.getElementById('reboot-btn');
const logList = document.getElementById('log-list');
const playerNameInput = document.getElementById('player-name-input');
const leaderboardList = document.getElementById('leaderboard-list');
const snifferBg = document.getElementById('sniffer-bg');

canvas.width = 500; canvas.height = 700;

let totalScore = 0; let accuracy = 0; let entropy = 0; 
let isGameOver = false; let isGameStarted = false;
let gameSpeed = 3.5; let streak = 0; 
let godMode = false; let laserActive = 0; 
let empFlash = 0; 
let currentPlayerName = "UNKNOWN";

let packets = []; let particles = []; let shockwaves = []; let floatingTexts = [];
let matrixDrops1 = []; let matrixDrops2 = []; 

// Background Setup
const letters = "01ABCDEFGHIJKLMNOPQRSTUVWXYZ";
for (let x = 0; x < canvas.width / 25; x++) matrixDrops1[x] = Math.random() * canvas.height;
for (let x = 0; x < canvas.width / 15; x++) matrixDrops2[x] = Math.random() * canvas.height;

const packetTypes = [
    { name: 'HTTPS', type: 'safe', color: '#00ffcc', shape: 'hex' },
    { name: 'TCP', type: 'safe', color: '#00ffcc', shape: 'hex' },
    { name: 'DDoS', type: 'malware', color: '#ff3366', shape: 'triangle' },
    { name: 'SQLi', type: 'malware', color: '#ff3366', shape: 'triangle' },
    { name: '0-DAY', type: 'malware', color: '#cc00ff', shape: 'star' }, 
    { name: 'LASER', type: 'powerup_laser', color: '#facc15', shape: 'diamond' }, 
    { name: 'EMP', type: 'powerup_emp', color: '#00ccff', shape: 'circle' } 
];

const threatDB = {
    'DDoS': "Mitigate using Rate Limiting and Anycast routing.",
    'SQLi': "Implement Parameterized Queries and input validation.",
    '0-DAY': "Unknown Signature! Engage AI heuristic analysis immediately."
};
let lastThreat = "";

// ==========================================
// 3. CLOUD LEADERBOARD LOGIC
// ==========================================
database.ref('global_leaderboard').orderByChild('score').limitToLast(10).on('value', (snapshot) => {
    let scores = [];
    snapshot.forEach((childSnapshot) => { scores.push(childSnapshot.val()); });
    scores.reverse();

    leaderboardList.innerHTML = '';
    if (scores.length === 0) {
        leaderboardList.innerHTML = '<li>No scores yet. Be the first!</li>';
    } else {
        scores.forEach((entry, index) => {
            let li = document.createElement('li');
            let prefix = index === 0 ? "🥇 " : index === 1 ? "🥈 " : index === 2 ? "🥉 " : `<span style="display:inline-block; width:20px;">${index + 1}.</span> `;
            li.innerHTML = `<span>${prefix}${entry.name}</span> <span style="color:#00ffcc;">${entry.score}</span>`;
            if(entry.name === currentPlayerName && entry.score === totalScore) { li.style.backgroundColor = "rgba(0, 255, 204, 0.15)"; }
            leaderboardList.appendChild(li);
        });
    }
});

function saveScoreToCloud(name, score) {
    if (score > 0 && !godMode) {
        database.ref('global_leaderboard').push({ name: name, score: score, timestamp: Date.now() });
    }
}

// ==========================================
// 4. UTILITIES & ANIMATIONS
// ==========================================
function addLog(msg, type) {
    if (!logList) return;
    const li = document.createElement('li'); li.className = `log-${type}`; li.innerText = msg;
    logList.appendChild(li);
    while (logList.childElementCount > 8) logList.removeChild(logList.firstElementChild);
}

// LIVE PACKET SNIFFER LOGIC
const hexChars = '0123456789ABCDEF';
setInterval(() => {
    if(!isGameStarted || isGameOver || !snifferBg) return;
    let str = "";
    for(let i=0; i<30; i++) str += "0x" + hexChars[Math.floor(Math.random()*16)] + hexChars[Math.floor(Math.random()*16)] + " ";
    snifferBg.innerText = str + "\n" + snifferBg.innerText.substring(0, 500);
}, 100);

function flashDiagram(type) {
    const p1 = document.getElementById('path-1'); const nF = document.getElementById('node-firewall');
    const p2 = document.getElementById('path-2'); const nS = document.getElementById('node-server');
    if(!p1) return;
    const pClass = type === 'safe' ? 'path-safe' : 'path-alert'; const nClass = type === 'safe' ? 'node-safe' : 'node-alert';
    p1.classList.add(pClass); nF.classList.add(nClass);
    if(type === 'safe') { p2.classList.add(pClass); nS.classList.add(nClass); }
    setTimeout(() => { p1.classList.remove(pClass); nF.classList.remove(nClass); p2.classList.remove(pClass); nS.classList.remove(nClass); }, 400);
}

// ==========================================
// 5. GAME OBJECTS
// ==========================================
const player = { x: 210, y: 650, width: 90, height: 18, speed: 8, dx: 0, trails: [] };

class Packet {
    constructor() {
        this.width = 50; this.height = 30;
        this.x = Math.random() * (canvas.width - this.width - 20) + 10; 
        this.startX = this.x; 
        this.y = -50;
        
        let rand = Math.random();
        let pType;
        if(rand < 0.03) pType = packetTypes[6]; 
        else if (rand < 0.06) pType = packetTypes[5]; 
        else if (rand < 0.15 && totalScore > 100) pType = packetTypes[4]; 
        else pType = packetTypes[Math.floor(Math.random() * 4)];
        
        this.name = pType.name; this.type = pType.type; this.color = pType.color; this.shape = pType.shape;
        this.speed = (Math.random() * 2) + gameSpeed;
        if(this.name === '0-DAY') this.speed += 2; 
    }
    
    draw() {
        ctx.shadowBlur = 15; ctx.shadowColor = this.color;
        ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.strokeStyle = this.color; ctx.lineWidth = 2;
        
        if(this.shape === 'hex') {
            ctx.beginPath(); ctx.moveTo(this.x + 10, this.y); ctx.lineTo(this.x + this.width - 10, this.y); ctx.lineTo(this.x + this.width, this.y + this.height/2); ctx.lineTo(this.x + this.width - 10, this.y + this.height); ctx.lineTo(this.x + 10, this.y + this.height); ctx.lineTo(this.x, this.y + this.height/2); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (this.shape === 'triangle') {
            ctx.beginPath(); ctx.moveTo(this.x + this.width/2, this.y); ctx.lineTo(this.x + this.width, this.y + this.height); ctx.lineTo(this.x, this.y + this.height); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (this.shape === 'diamond') {
            ctx.beginPath(); ctx.moveTo(this.x + this.width/2, this.y); ctx.lineTo(this.x + this.width, this.y + this.height/2); ctx.lineTo(this.x + this.width/2, this.y + this.height); ctx.lineTo(this.x, this.y + this.height/2); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (this.shape === 'circle') {
            ctx.beginPath(); ctx.arc(this.x + this.width/2, this.y + this.height/2, this.height/2, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        } else if (this.shape === 'star') {
            let cx = this.x + this.width/2; let cy = this.y + this.height/2; let spikes = 5; let outer = 18; let inner = 8;
            let rot = Math.PI/2*3; let x, y, step = Math.PI/spikes;
            ctx.beginPath(); ctx.moveTo(cx, cy - outer);
            for(let i=0; i<spikes; i++){
                x = cx + Math.cos(rot)*outer; y = cy + Math.sin(rot)*outer; ctx.lineTo(x,y); rot+=step;
                x = cx + Math.cos(rot)*inner; y = cy + Math.sin(rot)*inner; ctx.lineTo(x,y); rot+=step;
            }
            ctx.lineTo(cx, cy - outer); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        
        ctx.fillStyle = this.color; ctx.font = 'bold 12px Share Tech Mono'; ctx.textAlign = 'center'; ctx.fillText(this.name, this.x + this.width/2, this.y + 20); ctx.shadowBlur = 0;
    }
    update() { 
        this.y += this.speed; 
        if(this.name === '0-DAY') {
            this.x = this.startX + Math.sin(this.y * 0.1) * 40; 
            if(this.x < 0) this.x = 0; if(this.x > canvas.width - this.width) this.x = canvas.width - this.width;
        }
        this.draw(); 
    }
}

class Particle { constructor(x, y, color) { this.x = x; this.y = y; this.size = Math.random() * 4 + 1; this.sx = (Math.random() - 0.5) * 10; this.sy = (Math.random() - 0.5) * 10; this.color = color; this.life = 30; } update() { this.x+=this.sx; this.y+=this.sy; this.life--; ctx.fillStyle=this.color; ctx.fillRect(this.x,this.y,this.size,this.size); } }
class Shockwave { constructor(x, y, color, speed=5) { this.x = x; this.y = y; this.color = color; this.radius = 10; this.life = 20; this.speed = speed; } update() { this.radius += this.speed; this.life--; ctx.beginPath(); ctx.arc(this.x, this.y, this.radius, 0, Math.PI*2); ctx.strokeStyle = this.color; ctx.lineWidth = this.life/5; ctx.stroke(); } }
class FloatingText { constructor(x, y, text, color) { this.x = x; this.y = y; this.text = text; this.color = color; this.life = 40; } update() { this.y -= 1; this.life--; ctx.globalAlpha = this.life/40; ctx.fillStyle = this.color; ctx.font = 'bold 18px Share Tech Mono'; ctx.fillText(this.text, this.x, this.y); ctx.globalAlpha = 1; } }

document.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'a') player.dx = -player.speed; if (e.key === 'ArrowRight' || e.key === 'd') player.dx = player.speed; });
document.addEventListener('keyup', (e) => { if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) player.dx = 0; });
canvas.addEventListener('touchmove', (e) => {
    if(!isGameStarted || isGameOver) return; e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    player.x = (e.touches[0].clientX - rect.left) * (canvas.width / rect.width) - (player.width / 2); 
    if (player.x < 0) player.x = 0; if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;
}, { passive: false });

// ==========================================
// 6. MAIN LOOP
// ==========================================
function updateGame() {
    if (!isGameStarted || isGameOver) return;
    
    // Clear Canvas
    ctx.fillStyle = `rgba(5, 5, 8, 0.6)`; ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 1. Draw Cyberpunk Grid 
    ctx.strokeStyle = 'rgba(0, 255, 204, 0.05)'; ctx.lineWidth = 1;
    for(let i=0; i<canvas.width; i+=40) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,canvas.height); ctx.stroke(); }
    for(let i=0; i<canvas.height; i+=40) { ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(canvas.width,i); ctx.stroke(); }

    // 2. Draw Matrix Drops
    ctx.fillStyle = entropy > 30 ? '#442200' : '#002211'; ctx.font = '12px Share Tech Mono'; 
    for (let i = 0; i < matrixDrops2.length; i++) { ctx.fillText(letters.charAt(Math.floor(Math.random() * letters.length)), i * 15, matrixDrops2[i] * 15); if (matrixDrops2[i] * 15 > canvas.height && Math.random() > 0.95) matrixDrops2[i] = 0; matrixDrops2[i] += 0.5; }
    ctx.fillStyle = entropy > 70 ? '#ff3366' : '#00ffcc'; ctx.font = '16px Share Tech Mono'; 
    for (let i = 0; i < matrixDrops1.length; i++) { ctx.fillText(letters.charAt(Math.floor(Math.random() * letters.length)), i * 25, matrixDrops1[i] * 25); if (matrixDrops1[i] * 25 > canvas.height && Math.random() > 0.95) matrixDrops1[i] = 0; matrixDrops1[i] += 1; }

    // Update Player
    player.x += player.dx;
    if (player.x < 0) player.x = 0; if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;
    
    player.trails.push({x: player.x, y: player.y}); if(player.trails.length > 5) player.trails.shift();
    for(let i=0; i<player.trails.length; i++) { ctx.fillStyle = `rgba(0, 255, 204, ${i/10})`; ctx.beginPath(); ctx.ellipse(player.trails[i].x + player.width/2, player.trails[i].y + 10, player.width/2, 10, 0, 0, Math.PI*2); ctx.fill(); }

    ctx.shadowBlur = laserActive > 0 ? 30 : 20; ctx.shadowColor = laserActive > 0 ? '#facc15' : '#00ffcc';
    ctx.fillStyle = laserActive > 0 ? '#facc15' : '#00ffcc';
    ctx.beginPath(); ctx.ellipse(player.x + player.width/2, player.y + 10, player.width/2, 15, 0, Math.PI, 0); ctx.fill(); ctx.shadowBlur = 0;

    if (laserActive > 0) {
        laserActive--; ctx.shadowBlur = 20; ctx.shadowColor = '#00ccff'; ctx.fillStyle = 'rgba(0, 204, 255, 0.7)';
        ctx.fillRect(player.x + 10, 0, player.width - 20, player.y); ctx.shadowBlur = 0;
    }

    if (Math.random() < 0.035) packets.push(new Packet());

    for (let i = 0; i < packets.length; i++) {
        let p = packets[i]; p.update();
        
        if (laserActive > 0 && p.type === 'malware' && p.x > player.x && p.x < player.x + player.width) {
            for(let j=0; j<15; j++) particles.push(new Particle(p.x+p.width/2, p.y+p.height/2, p.color));
            floatingTexts.push(new FloatingText(p.x, p.y, "+20 SCORE!", "#00ccff"));
            totalScore += 20; scoreElement.innerText = totalScore;
            packets.splice(i, 1); i--; continue;
        }

        if (p.y + p.height >= player.y && p.y <= player.y + 20 && p.x + p.width >= player.x && p.x <= player.x + player.width) {
            for(let j=0; j<15; j++) particles.push(new Particle(p.x+p.width/2, p.y+p.height, p.color));
            shockwaves.push(new Shockwave(p.x+p.width/2, p.y+p.height, p.color));
            flashDiagram(p.type);

            if (p.type === 'powerup_emp') {
                empFlash = 1.0; 
                packets = []; 
                totalScore += 100; scoreElement.innerText = totalScore;
                shockwaves.push(new Shockwave(canvas.width/2, canvas.height/2, '#fff', 30));
                addLog(`> [SYSTEM] EMP DETONATED!`, 'emp');
                let eAlert = document.getElementById('emp-alert');
                eAlert.style.display = 'block'; setTimeout(() => eAlert.style.display = 'none', 2000);
                break; 
            }
            else if (p.type === 'powerup_laser') {
                laserActive = 300; addLog(`> [SYSTEM] DPI LASER ENGAGED!`, 'laser');
            } 
            else if (p.type === 'safe') {
                accuracy += 5; streak++; totalScore += 10; addLog(`> [SUCCESS] ${p.name} Routed.`, 'safe');
                floatingTexts.push(new FloatingText(p.x, p.y, "+10", "#00ffcc"));
                
                if(streak > 0 && streak % 3 === 0) {
                    let cAlert = document.getElementById('combo-alert');
                    document.getElementById('combo-count').innerText = streak;
                    cAlert.style.display = 'block'; cAlert.style.animation = 'none'; cAlert.offsetHeight; cAlert.style.animation = 'floatUp 1s ease-out forwards';
                    totalScore += 50; floatingTexts.push(new FloatingText(player.x, player.y - 30, "+50 BONUS!", "#facc15"));
                }
                scoreElement.innerText = totalScore;
                if (accuracy >= 100) { accuracy = 0; gameSpeed += 0.5; addLog(`> AI LEVEL UP!`, 'system'); }
            } 
            else if (p.type === 'malware' && !godMode) {
                streak = 0; lastThreat = p.name;
                let dmg = p.name === '0-DAY' ? 50 : 25;
                entropy += dmg; 
                
                addLog(`> [ALERT] ${p.name} Breach!`, p.name === '0-DAY' ? 'zeroday' : 'alert');
                floatingTexts.push(new FloatingText(p.x, p.y, "BREACH!", "#ff3366"));
                canvas.classList.add('shake'); setTimeout(() => canvas.classList.remove('shake'), 400);
                
                if (entropy >= 100) { entropyElement.innerText = '100%'; endGame(); }
                else if (entropyElement) entropyElement.innerText = entropy + '%';
            }
            packets.splice(i, 1); i--;
        } else if (p.y > canvas.height) { 
            if(p.type === 'safe') streak = 0; packets.splice(i, 1); i--; 
        }
    }

    for (let i = 0; i < particles.length; i++) { particles[i].update(); if (particles[i].life <= 0) { particles.splice(i, 1); i--; } }
    for (let i = 0; i < shockwaves.length; i++) { shockwaves[i].update(); if (shockwaves[i].life <= 0) { shockwaves.splice(i, 1); i--; } }
    for (let i = 0; i < floatingTexts.length; i++) { floatingTexts[i].update(); if (floatingTexts[i].life <= 0) { floatingTexts.splice(i, 1); i--; } }

    // 3. EMP White Flash
    if(empFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${empFlash})`; ctx.fillRect(0, 0, canvas.width, canvas.height);
        empFlash -= 0.03;
    }

    // 4. NEW: Subtle Red Pulsating Border instead of dark blur
    if(entropy > 0 && empFlash <= 0) {
        let pulse = (Math.sin(Date.now() * 0.005) + 1) / 2; // 0 to 1
        let intensity = (entropy / 100) * 0.4 * pulse; // Max 0.4 opacity
        
        ctx.fillStyle = `rgba(255, 51, 102, ${intensity})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Red glow around the edges
        ctx.strokeStyle = `rgba(255, 51, 102, ${entropy / 100})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(updateGame);
}

// ==========================================
// 7. GAME OVER
// ==========================================
function endGame() {
    isGameOver = true;
    if(gameOverScreen) gameOverScreen.style.display = 'flex';
    addLog('> [CRITICAL] System Down!', 'alert');
    
    document.getElementById('final-score').innerText = totalScore;
    document.getElementById('threat-cause').innerText = lastThreat;
    document.getElementById('threat-advice').innerText = threatDB[lastThreat] || "Investigate network logs.";
    document.getElementById('final-accuracy').innerText = godMode ? "100% (GOD MODE)" : "Needs Retraining";

    saveScoreToCloud(currentPlayerName, totalScore);
}

if (startBtn) startBtn.addEventListener('click', () => {
    if (isGameStarted) return; 
    let inputName = playerNameInput.value.trim();
    if(inputName === "") { alert("Please enter an Agent Name!"); return; }
    currentPlayerName = inputName;
    isGameStarted = true; 
    if(startScreen) startScreen.style.display = 'none';
    addLog(`> Agent ${currentPlayerName} Authenticated.`, 'safe'); updateGame(); 
});

if (rebootBtn) rebootBtn.addEventListener('click', () => {
    accuracy = 0; entropy = 0; gameSpeed = 3.5; streak = 0; laserActive = 0; totalScore = 0; scoreElement.innerText = "0"; empFlash = 0;
    packets = []; particles = []; shockwaves = []; floatingTexts = []; isGameOver = false;
    if(entropyElement) entropyElement.innerText = '0%';
    if(gameOverScreen) gameOverScreen.style.display = 'none';
    addLog('> System Rebooted.', 'system'); updateGame();
});