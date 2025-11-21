const socket = io();
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let gameState = { players: {}, loot: [] };
let myId = null;
let inEditMode = false;
let currentZoom = 1.0;

// Drag & Drop Logic
let holdingItem = null;
let hoverCell = { x: -1, y: -1 };

// Input
const movement = { up: false, down: false, left: false, right: false };

// --- INPUT HANDLER ---
document.addEventListener('keydown', e => {
    if (e.code === 'Space') {
        toggleEditMode();
        return;
    }
    if (!inEditMode) {
        if(e.code === 'KeyA') movement.left = true;
        if(e.code === 'KeyW') movement.up = true;
        if(e.code === 'KeyD') movement.right = true;
        if(e.code === 'KeyS') movement.down = true;
    }
});

document.addEventListener('keyup', e => {
    if(e.code === 'KeyA') movement.left = false;
    if(e.code === 'KeyW') movement.up = false;
    if(e.code === 'KeyD') movement.right = false;
    if(e.code === 'KeyS') movement.down = false;
});

function toggleEditMode() {
    inEditMode = !inEditMode;
    if (!inEditMode && holdingItem) {
        inEditMode = true; 
        alert("Leg erst das Item ab!");
    }
}

canvas.addEventListener('mousemove', e => updateHoverCell(e.clientX, e.clientY));
canvas.addEventListener('mousedown', e => {
    if (!inEditMode || !myId) return;
    if (e.button === 2) handleRightClick();
    if (e.button === 0) handleLeftClick();
});
canvas.oncontextmenu = function(e) { e.preventDefault(); }


// --- LOGIK: INTERAKTION ---

function updateHoverCell(mx, my) {
    if (!inEditMode || !myId || !gameState.players[myId]) return;
    const p = gameState.players[myId];
    const cellSize = 25;
    const gridW = p.gridSize * cellSize;
    
    const screenCX = canvas.width / 2;
    const screenCY = canvas.height / 2;
    const realDx = (mx - screenCX) / currentZoom;
    const realDy = (my - screenCY) / currentZoom;
    const relX = realDx - (-gridW / 2);
    const relY = realDy - (-gridW / 2);
    
    if (relX >= 0 && relX < gridW && relY >= 0 && relY < gridW) {
        hoverCell.x = Math.floor(relX / cellSize);
        hoverCell.y = Math.floor(relY / cellSize);
    } else {
        hoverCell.x = -1;
    }
}

function handleLeftClick() {
    const p = gameState.players[myId];
    if (holdingItem) {
        // Ablegen
        if (hoverCell.x !== -1 && canPlace(p.grid, holdingItem.matrix, hoverCell.x, hoverCell.y, p.gridSize)) {
            placeItem(p.grid, holdingItem, hoverCell.x, hoverCell.y);
            socket.emit('move_item', { newGrid: p.grid });
            holdingItem = null;
        }
    } else {
        // Aufheben
        if (hoverCell.x !== -1) {
            const cell = p.grid[hoverCell.y][hoverCell.x];
            if (cell) {
                // Core Schutz beim Bewegen? Optional. Hier erlauben wir bewegen, aber nicht löschen.
                holdingItem = extractItem(p.grid, cell.invId, p.gridSize);
                socket.emit('move_item', { newGrid: p.grid });
            }
        }
    }
}

function handleRightClick() {
    const p = gameState.players[myId];
    if (hoverCell.x !== -1) {
        const cell = p.grid[hoverCell.y][hoverCell.x];
        if (cell) {
            // CORE SCHUTZ
            if (cell.invId === 'CORE_BLOCK') {
                // Optional: Sound abspielen oder visual feedback
                return;
            }
            deleteItemFromGrid(p.grid, cell.invId);
            socket.emit('trash_item', { newGrid: p.grid });
        }
    }
}

// --- GRID HELPERS ---
function extractItem(grid, invId, size) {
    let cells = [];
    let color = '#fff';
    for(let y=0; y<size; y++) {
        for(let x=0; x<size; x++) {
            if(grid[y][x] && grid[y][x].invId === invId) {
                cells.push({x, y});
                color = grid[y][x].color;
                grid[y][x] = null;
            }
        }
    }
    if(cells.length === 0) return null;
    let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
    cells.forEach(c => { minX=Math.min(minX,c.x); minY=Math.min(minY,c.y); maxX=Math.max(maxX,c.x); maxY=Math.max(maxY,c.y); });
    const w = maxX - minX + 1; const h = maxY - minY + 1;
    let matrix = Array.from({length:h}, () => Array(w).fill(0));
    cells.forEach(c => matrix[c.y - minY][c.x - minX] = 1);
    return { matrix, color, invId, w, h };
}
function canPlace(grid, matrix, startX, startY, gridSize) {
    const h=matrix.length; const w=matrix[0].length;
    if (startX+w > gridSize || startY+h > gridSize) return false;
    for(let y=0; y<h; y++) for(let x=0; x<w; x++) if (matrix[y][x]===1 && grid[startY+y][startX+x]!==null) return false;
    return true;
}
function placeItem(grid, item, startX, startY) {
    const m = item.matrix;
    for(let y=0; y<m.length; y++) for(let x=0; x<m[0].length; x++) if (m[y][x]===1) grid[startY+y][startX+x] = { color: item.color, invId: item.invId, relX: x, relY: y };
}
function deleteItemFromGrid(grid, invId) {
    for(let y=0; y<grid.length; y++) for(let x=0; x<grid[0].length; x++) if(grid[y][x] && grid[y][x].invId === invId) grid[y][x] = null;
}

// --- RENDER LOOP ---

setInterval(() => {
    if (!inEditMode) socket.emit('movement', movement);
}, 1000 / 60);

socket.on('state', (state) => { gameState = state; myId = socket.id; draw(); });

function draw() {
    // --- ZOOM BERECHNUNG ---
    let myGridSize = 5;
    if (gameState.players[myId]) myGridSize = gameState.players[myId].gridSize;

    // Basis Zoom: Je größer das Grid, desto kleiner der Zoom
    let baseZoom = 5 / Math.max(5, myGridSize - 2); 
    const targetZoom = inEditMode ? baseZoom * 1.3 : baseZoom; // Edit Mode etwas näher
    currentZoom += (targetZoom - currentZoom) * 0.05;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.save();
    ctx.translate(canvas.width/2, canvas.height/2);
    ctx.scale(currentZoom, currentZoom);
    
    let me = gameState.players[myId];
    if (me) ctx.translate(-me.x, -me.y);

    // Hintergrund Gitter
    drawBackgroundGrid(me ? me.x : 0, me ? me.y : 0);

    // Loot
    gameState.loot.forEach(l => drawMiniShape(l.x, l.y, l.shape, 18));

    // Spieler
    for (let id in gameState.players) drawPlayer(gameState.players[id]);
    
    ctx.restore();

    // UI
    if (inEditMode) {
        drawEditOverlay();
        if (holdingItem) drawHeldItem();
    } else {
        drawHUD(me);
    }
}

function drawBackgroundGrid(camX, camY) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    const gridSize = 100;
    const offsetX = camX % gridSize;
    const offsetY = camY % gridSize;
    const visibleRange = (canvas.width / currentZoom) + gridSize*2;

    ctx.beginPath();
    for(let i = camX - visibleRange; i < camX + visibleRange; i+=gridSize) {
        let x = Math.round(i - offsetX);
        ctx.moveTo(x, camY - visibleRange);
        ctx.lineTo(x, camY + visibleRange);
    }
    for(let i = camY - visibleRange; i < camY + visibleRange; i+=gridSize) {
        let y = Math.round(i - offsetY);
        ctx.moveTo(camX - visibleRange, y);
        ctx.lineTo(camX + visibleRange, y);
    }
    ctx.stroke();
    ctx.restore();
}

function drawPlayer(p) {
    const cellSize = 25;
    const gridW = p.gridSize * cellSize;
    const startX = p.x - gridW/2;
    const startY = p.y - gridW/2;
    const isMe = p.id === myId;

    ctx.fillStyle = 'rgba(20, 20, 25, 0.9)';
    if (isMe) {
        ctx.shadowColor = inEditMode ? '#00FFFF' : 'rgba(255,255,255,0.3)';
        ctx.shadowBlur = inEditMode ? 20 : 10;
    }
    ctx.beginPath();
    ctx.roundRect(startX-5, startY-5, gridW+10, gridW+10, 8);
    ctx.fill();
    ctx.shadowBlur = 0;

    for(let y=0; y<p.gridSize; y++) {
        for(let x=0; x<p.gridSize; x++) {
            let cell = p.grid[y][x];
            let cx = startX + x*cellSize;
            let cy = startY + y*cellSize;
            
            ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
            ctx.fillRect(cx+1, cy+1, cellSize-2, cellSize-2);
            
            if (isMe && inEditMode && !holdingItem && hoverCell.x === x && hoverCell.y === y && !cell) {
                 ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
                 ctx.fillRect(cx, cy, cellSize, cellSize);
            }

            if (cell) {
                drawJewelBlock(cx, cy, cellSize, cell.color);
                // Highlight Core wenn Hover
                if (cell.invId === 'CORE_BLOCK' && isMe && inEditMode && hoverCell.x===x && hoverCell.y===y) {
                    ctx.strokeStyle = 'red';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(cx, cy, cellSize, cellSize);
                }
            }
        }
    }
}

function drawJewelBlock(x, y, size, color) {
    const padding = 2;
    const innerSize = size - padding*2;
    const cx = x + padding + innerSize/2;
    const cy = y + padding + innerSize/2;
    
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, innerSize/1.5);
    grad.addColorStop(0, lightenColor(color, 40));
    grad.addColorStop(0.6, color);
    grad.addColorStop(1, darkenColor(color, 20));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x+padding, y+padding, innerSize, innerSize, 4);
    ctx.fill();
    
    ctx.strokeStyle = lightenColor(color, 60);
    ctx.lineWidth = 1;
    ctx.stroke();
}

function drawHeldItem() {
    if (hoverCell.x === -1) return;
    const p = gameState.players[myId];
    const cellSize = 25 * currentZoom;
    const screenCX = canvas.width/2;
    const screenCY = canvas.height/2;
    const startX = screenCX - (p.gridSize * cellSize)/2;
    const startY = screenCY - (p.gridSize * cellSize)/2;
    const targetX = startX + hoverCell.x * cellSize;
    const targetY = startY + hoverCell.y * cellSize;
    const valid = canPlace(p.grid, holdingItem.matrix, hoverCell.x, hoverCell.y, p.gridSize);
    
    const m = holdingItem.matrix;
    for(let y=0; y<m.length; y++) {
        for(let x=0; x<m[0].length; x++) {
            if(m[y][x] === 1) {
                const bx = targetX + x*cellSize;
                const by = targetY + y*cellSize;
                ctx.fillStyle = valid ? `rgba(50, 255, 50, 0.5)` : `rgba(255, 50, 50, 0.5)`;
                ctx.fillRect(bx, by, cellSize, cellSize);
                ctx.globalAlpha = 0.6;
                drawJewelBlock(bx, by, cellSize, holdingItem.color);
                ctx.globalAlpha = 1.0;
            }
        }
    }
}

function drawMiniShape(x, y, shape, size) {
    const m = shape.matrix;
    ctx.shadowColor = shape.color;
    ctx.shadowBlur = 25;
    const w = m[0].length * size;
    const h = m.length * size;
    const pulse = 1 + Math.sin(Date.now() / 300) * 0.08;
    const finalSize = size * pulse;
    
    for(let r=0; r<m.length; r++) {
        for(let c=0; c<m[0].length; c++) {
            if(m[r][c]===1) {
                ctx.fillStyle = shape.color;
                ctx.fillRect(x - w/2 + c*finalSize, y - h/2 + r*finalSize, finalSize-2, finalSize-2);
            }
        }
    }
    ctx.shadowBlur = 0;
}

function drawEditOverlay() {
    const grad = ctx.createLinearGradient(0,0, canvas.width, 0);
    grad.addColorStop(0, 'rgba(0,255,255,0.2)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.8)');
    grad.addColorStop(1, 'rgba(0,255,255,0.2)');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0, canvas.width, 110);
    
    // Prüfen auf Core Hover
    let isCore = false;
    if (gameState.players[myId] && hoverCell.x !== -1) {
        const p = gameState.players[myId];
        const cell = p.grid[hoverCell.y][hoverCell.x];
        if (cell && cell.invId === 'CORE_BLOCK') isCore = true;
    }

    ctx.textAlign = 'center';
    if (isCore) {
        ctx.shadowColor = 'red'; ctx.shadowBlur = 15;
        ctx.fillStyle = 'red';
        ctx.font = '900 36px Arial';
        ctx.fillText("CORE NICHT LÖSCHBAR", canvas.width/2, 50);
    } else {
        ctx.shadowColor = '#00FFFF'; ctx.shadowBlur = 10;
        ctx.fillStyle = '#00FFFF';
        ctx.font = '900 36px Arial';
        ctx.fillText("INVENTAR MODUS", canvas.width/2, 50);
    }
    
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'white';
    ctx.font = 'bold 18px Arial';
    ctx.fillText("Linksklick: Nehmen/Ablegen | Rechtsklick: Müll | SPACE: Zurück", canvas.width/2, 85);
}

function drawHUD(me) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.roundRect(10, 10, 250, 80, 10);
    ctx.fill();
    ctx.fillStyle = 'white';
    ctx.font = 'bold 18px Arial';
    ctx.fillText("SPACE: Inventar Modus", 30, 40);
    if(me) {
         ctx.font = '16px Arial';
         ctx.fillText(`Score: ${me.score} | Grid: ${me.gridSize}x${me.gridSize}`, 30, 70);
    }
}

function lightenColor(color, percent) {
    const num = parseInt(color.replace("#",""),16), amt = Math.round(2.55 * percent), R = (num >> 16) + amt, B = (num >> 8 & 0x00FF) + amt, G = (num & 0x0000FF) + amt;
    return "#" + (0x1000000 + (R<255?R<1?0:R:255)*0x10000 + (B<255?B<1?0:B:255)*0x100 + (G<255?G<1?0:G:255)).toString(16).slice(1);
}
function darkenColor(color, percent) {
    const num = parseInt(color.replace("#",""),16), amt = Math.round(2.55 * percent), R = (num >> 16) - amt, B = (num >> 8 & 0x00FF) - amt, G = (num & 0x0000FF) - amt;
    return "#" + (0x1000000 + (R>0?R>255?255:R:0)*0x10000 + (B>0?B>255?255:B:0)*0x100 + (G>0?G>255?255:G:0)).toString(16).slice(1);
}

if (!CanvasRenderingContext2D.prototype.roundRect) { CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { if (w < 2 * r) r = w / 2; if (h < 2 * r) r = h / 2; this.beginPath(); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); return this; }; }