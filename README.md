# Backpack.io (GridPack)

A real-time multiplayer IO game that combines open-world exploration with strategic inventory management puzzles.

![Gameplay Screenshot](backpackio%20screenshot.png)
*Gameplay showing the player's grid, loot on the ground, and the inventory edit mode.*

## 🎮 Game Concept

You start as a small 5x5 grid roaming a massive 3000x3000 world. The world is scattered with "Tetris-like" polyomino shapes. Your goal is to collect these shapes by driving over them.

The catch? You must fit them perfectly into your grid-based backpack. If you run out of space, you must enter "Edit Mode" to rearrange your inventory or delete items to make room.

As you fill your grid, you level up and your backpack grows larger, allowing you to carry even more complex shapes.

**⚠️ Important:** In the center of your grid is a white **Core Block**. You must protect it. It cannot be moved or deleted.

## ✨ Features

* **Real-time Multiplayer:** See other players moving around the map (powered by Socket.io).
* **Massive World:** A 3000x3000 pixel map populated with hundreds of loot items.
* **Inventory Puzzle:** Collect shapes that are randomly rotated. Fit them into your grid to score points.
* **Dynamic Growth:** Fill your inventory to level up. Your grid expands from 5x5 to 10x10, 15x15, and beyond.
* **Edit Mode:** Press SPACE to pause movement and enter a tactical view.
* **Drag & Drop System:** Use the mouse to rearrange items in your backpack to optimize space.
* **Neon Visuals:** Glowing loot and jewel-like inventory blocks with a dynamic camera zoom.

## 🕹️ Controls

| Key / Action | Function |
| :--- | :--- |
| **W, A, S, D** | Move your character |
| **SPACE** | Toggle "Edit Mode" (Inventory View) |
| **Mouse (in Edit Mode)** | Hover to highlight items and slots |
| **Left Click (in Edit Mode)** | Pick up / Place an item |
| **Right Click (in Edit Mode)** | Delete an item (Trash) |

## 🛠️ &nbsp; Installation & Setup

If you want to run this game locally on your machine for development:

1.  **Clone the repository**
    ```bash
    git clone [https://github.com/AlanTuringKor/backpack-io-game.git](https://github.com/AlanTuringKor/backpack-io-game.git)
    cd backpack-io-game
    ```

2.  **Install Dependencies**
    Make sure you have [Node.js](https://nodejs.org/) installed.
    ```bash
    npm install
    ```

3.  **Start the Server**
    ```bash
    node server.js
    ```
    *You should see: `Server läuft auf Port 3000!`*

4.  **Play!**
    Open your browser and navigate to: `http://localhost:3000`

## 💻 Tech Stack

* **Backend:** Node.js, Express
* **Real-time Communication:** Socket.io
* **Frontend:** HTML5 Canvas API, Vanilla JavaScript (No frameworks)