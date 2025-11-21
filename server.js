const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);

app.use(express.static('public'));

// --- KONFIGURATION ---
const MAP_W = 3000;
const MAP_H = 3000;

// Formen & Farben
const SHAPES = [
    { name: 'O', matrix: [[1,1],[1,1]], color: '#FFD700' }, 
    { name: 'I', matrix: [[1],[1],[1],[1]], color: '#00FFFF' }, 
    { name: 'L', matrix: [[1,0],[1,0],[1,1]], color: '#FF4500' }, 
    { name: 'T', matrix: [[1,1,1],[0,1,0]], color: '#9932CC' }, 
    { name: 'S', matrix: [[0,1,1],[1,1,0]], color: '#32CD32' }, 
    { name: 'J', matrix: [[0,1],[0,1],[1,1]], color: '#1E90FF' }, 
    { name: 'Z', matrix: [[1,1,0],[0,1,1]], color: '#FF1493' } 
];

let players = {};
let loot = [];

// Start-Loot: 400 Stück für die große Map
for(let i=0; i<400; i++) spawnLoot();

io.on('connection', (socket) => {
    console.log('Spieler verbunden:', socket.id);

    players[socket.id] = {
        id: socket.id,
        x: MAP_W / 2,
        y: MAP_H / 2,
        gridSize: 5,
        grid: createStarterGrid(), // Startet mit Core in der Mitte
        score: 0
    };

    socket.on('move_item', (data) => {
        const p = players[socket.id];
        if (p) p.grid = data.newGrid;
    });

    socket.on('trash_item', (data) => {
         const p = players[socket.id];
         if(p) p.grid = data.newGrid;
    });
    
    socket.on('movement', (data) => {
        const p = players[socket.id];
        if (p) {
            const speed = 6;
            if (data.left) p.x -= speed;
            if (data.right) p.x += speed;
            if (data.up) p.y -= speed;
            if (data.down) p.y += speed;
            p.x = Math.max(50, Math.min(MAP_W-50, p.x));
            p.y = Math.max(50, Math.min(MAP_H-50, p.y));
        }
    });

    socket.on('disconnect', () => {
        delete players[socket.id];
    });
});

// --- GAME LOOP ---
setInterval(() => {
    checkCollisions();
    // Loot nachfüllen
    if(loot.length < 350 && Math.random() < 0.1) spawnLoot();
    io.emit('state', { players, loot });
}, 1000 / 60);


// --- LOGIK ---
function checkCollisions() {
    for (let id in players) {
        let p = players[id];
        for (let i = loot.length - 1; i >= 0; i--) {
            let item = loot[i];
            let dx = p.x - item.x;
            let dy = p.y - item.y;
            
            if (Math.sqrt(dx*dx + dy*dy) < 45) {
                if (tryAutoPickup(p, item)) {
                    loot.splice(i, 1);
                    p.score += 10;
                    
                    // LEVEL UP CHECK:
                    // Wenn weniger als 4 Slots frei sind -> Wachsen!
                    if (getEmptySlotCount(p.grid) < 4) {
                        expandGrid(p, 5); // +5 größer werden
                    }
                }
            }
        }
    }
}

function tryAutoPickup(player, item) {
    const g = player.grid;
    const s = item.shape.matrix;
    const size = player.gridSize;

    for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
            if (canPlace(g, s, x, y, size)) {
                placeItem(g, item, x, y);
                return true;
            }
        }
    }
    return false;
}

function canPlace(grid, shapeMatrix, startX, startY, gridSize) {
    const shapeH = shapeMatrix.length;
    const shapeW = shapeMatrix[0].length;
    if (startX + shapeW > gridSize || startY + shapeH > gridSize) return false;
    for (let sy = 0; sy < shapeH; sy++) {
        for (let sx = 0; sx < shapeW; sx++) {
            if (shapeMatrix[sy][sx] === 1) {
                if (grid[startY + sy][startX + sx] !== null) return false;
            }
        }
    }
    return true;
}

function placeItem(grid, item, startX, startY) {
    const shapeMatrix = item.shape.matrix;
    const inventoryId = Math.random().toString(36).substr(2, 9);
    
    for (let sy = 0; sy < shapeMatrix.length; sy++) {
        for (let sx = 0; sx < shapeMatrix[0].length; sx++) {
            if (shapeMatrix[sy][sx] === 1) {
                grid[startY + sy][startX + sx] = {
                    color: item.shape.color,
                    invId: inventoryId,
                    relX: sx,
                    relY: sy
                };
            }
        }
    }
}

function expandGrid(p, amount) {
    const oldSize = p.gridSize;
    const newSize = oldSize + amount;
    
    // Neues leeres Grid erstellen
    let newGrid = createEmptyGrid(newSize); 
    
    // Altes Grid reinkopieren
    for(let y=0; y<oldSize; y++) {
        for(let x=0; x<oldSize; x++) {
            newGrid[y][x] = p.grid[y][x];
        }
    }
    
    p.gridSize = newSize;
    p.grid = newGrid;
}

// Start-Grid (mit Core)
function createStarterGrid() {
    let grid = createEmptyGrid(5);
    // Core Block
    grid[2][2] = { color: '#FFFFFF', invId: 'CORE_BLOCK', relX: 0, relY: 0 };
    return grid;
}

// Leeres Grid (für Expansion)
function createEmptyGrid(size) {
    let grid = [];
    for(let y=0; y<size; y++) {
        let row = [];
        for(let x=0; x<size; x++) row.push(null);
        grid.push(row);
    }
    return grid;
}

function spawnLoot() {
    const baseShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    let matrix = baseShape.matrix.map(row => [...row]);
    const rotations = Math.floor(Math.random() * 4);
    for(let r=0; r<rotations; r++) matrix = rotateMatrix(matrix);

    loot.push({
        x: Math.random() * (MAP_W - 100) + 50,
        y: Math.random() * (MAP_H - 100) + 50,
        shape: { name: baseShape.name, color: baseShape.color, matrix: matrix }
    });
}

function rotateMatrix(matrix) {
    const N = matrix.length;
    const M = matrix[0].length;
    let newMatrix = [];
    for(let i=0; i<M; i++) newMatrix.push(new Array(N).fill(0));
    for (let i = 0; i < N; i++) {
        for (let j = 0; j < M; j++) {
            newMatrix[j][N - 1 - i] = matrix[i][j];
        }
    }
    return newMatrix;
}

function getEmptySlotCount(grid) {
    let empty = 0;
    for(let y=0; y<grid.length; y++) {
        for(let x=0; x<grid[0].length; x++) {
            if (grid[y][x] === null) empty++;
        }
    }
    return empty;
}

http.listen(3000, () => console.log('Server läuft auf Port 3000!'));