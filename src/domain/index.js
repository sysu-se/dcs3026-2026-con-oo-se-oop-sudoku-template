const SUDOKU_SIZE = 9

function cloneGrid(grid) {
	return grid.map(row => row.slice())
}

function assertGrid(grid) {
	if (!Array.isArray(grid) || grid.length !== SUDOKU_SIZE) {
		throw new Error('Sudoku grid must be a 9x9 array')
	}

	for (const row of grid) {
		if (!Array.isArray(row) || row.length !== SUDOKU_SIZE) {
			throw new Error('Sudoku grid must be a 9x9 array')
		}

		for (const cell of row) {
			if (typeof cell !== 'number' || cell < 0 || cell > 9) {
				throw new Error('Sudoku cell values must be numbers between 0 and 9')
			}
		}
	}
}

function getInvalidCells(grid) {
	const invalid = []

	for (let y = 0; y < SUDOKU_SIZE; y++) {
		for (let x = 0; x < SUDOKU_SIZE; x++) {
			const value = grid[y][x]
			if (!value) continue

			for (let i = 0; i < SUDOKU_SIZE; i++) {
				if (i !== x && grid[y][i] === value) {
					invalid.push({ row: y, col: x })
					break
				}
			}

			for (let i = 0; i < SUDOKU_SIZE; i++) {
				if (i !== y && grid[i][x] === value) {
					invalid.push({ row: y, col: x })
					break
				}
			}

			const startRow = Math.floor(y / 3) * 3
			const startCol = Math.floor(x / 3) * 3
			for (let row = startRow; row < startRow + 3; row++) {
				for (let col = startCol; col < startCol + 3; col++) {
					if ((row !== y || col !== x) && grid[row][col] === value) {
						invalid.push({ row: y, col: x })
						row = startRow + 3
						break
					}
				}
			}
		}
	}

	return invalid
}

function formatGrid(grid) {
	return grid
		.map(row => row.map(cell => (cell === 0 ? '.' : cell)).join(' '))
		.join('\n')
}

export function createSudoku(initialGrid = Array.from({ length: SUDOKU_SIZE }, () => Array(SUDOKU_SIZE).fill(0)), currentGrid = null) {
	assertGrid(initialGrid)
	const initial = cloneGrid(initialGrid)
	const grid = currentGrid ? cloneGrid(currentGrid) : cloneGrid(initial)

	return {
		getGrid() {
			return cloneGrid(grid)
		},

		getInitialGrid() {
			return cloneGrid(initial)
		},

		isFixed(row, col) {
			return initial[row][col] !== 0
		},

		guess({ row, col, value }) {
			if (!Number.isInteger(row) || row < 0 || row >= SUDOKU_SIZE) {
				throw new Error('Row must be an integer between 0 and 8')
			}
			if (!Number.isInteger(col) || col < 0 || col >= SUDOKU_SIZE) {
				throw new Error('Col must be an integer between 0 and 8')
			}
			if (!Number.isInteger(value) || value < 0 || value > 9) {
				throw new Error('Value must be an integer between 0 and 9')
			}
			if (initial[row][col] !== 0 && value !== initial[row][col]) {
				throw new Error('Cannot change a fixed initial cell')
			}

			grid[row][col] = value
		},

		clone() {
			return createSudoku(initial, grid)
		},

		toJSON() {
			return {
				initialGrid: cloneGrid(initial),
				grid: cloneGrid(grid),
			}
		},

		toString() {
			return formatGrid(grid)
		},

		validate() {
			const invalidCells = getInvalidCells(grid)
			return {
				valid: invalidCells.length === 0,
				invalidCells,
			}
		},
	}
}

export function createSudokuFromJSON(json) {
	if (!json || !Array.isArray(json.grid) || !Array.isArray(json.initialGrid)) {
		throw new Error('Invalid Sudoku JSON payload')
	}

	return createSudoku(json.initialGrid, json.grid)
}

export function createGame({ sudoku }) {
	if (!sudoku || typeof sudoku.getGrid !== 'function') {
		throw new Error('Game requires a Sudoku instance')
	}

	const history = []
	const future = []
	let currentSudoku = sudoku.clone()

	return {
		getSudoku() {
			return currentSudoku.clone()
		},

		guess(move) {
			if (!move || typeof move !== 'object') {
				throw new Error('Guess requires an object with row, col and value')
			}

			history.push(currentSudoku.clone())
			future.length = 0
			currentSudoku = currentSudoku.clone()
			currentSudoku.guess(move)
		},

		undo() {
			if (!history.length) return
			future.push(currentSudoku.clone())
			currentSudoku = history.pop()
		},

		redo() {
			if (!future.length) return
			history.push(currentSudoku.clone())
			currentSudoku = future.pop()
		},

		canUndo() {
			return history.length > 0
		},

		canRedo() {
			return future.length > 0
		},

		toJSON() {
			return {
				sudoku: currentSudoku.toJSON(),
				history: history.map(s => s.toJSON()),
				future: future.map(s => s.toJSON()),
			}
		},
	}
}

export function createGameFromJSON(json) {
	if (!json || !json.sudoku) {
		throw new Error('Invalid Game JSON payload')
	}

	const history = Array.isArray(json.history)
		? json.history.map(item => createSudokuFromJSON(item))
		: []

	const future = Array.isArray(json.future)
		? json.future.map(item => createSudokuFromJSON(item))
		: []

	let currentSudoku = createSudokuFromJSON(json.sudoku)

	return {
		getSudoku() {
			return currentSudoku.clone()
		},

		guess(move) {
			if (!move || typeof move !== 'object') {
				throw new Error('Guess requires an object with row, col and value')
			}

			history.push(currentSudoku.clone())
			future.length = 0
			currentSudoku = currentSudoku.clone()
			currentSudoku.guess(move)
		},

		undo() {
			if (!history.length) return
			future.push(currentSudoku.clone())
			currentSudoku = history.pop()
		},

		redo() {
			if (!future.length) return
			history.push(currentSudoku.clone())
			currentSudoku = future.pop()
		},

		canUndo() {
			return history.length > 0
		},

		canRedo() {
			return future.length > 0
		},

		toJSON() {
			return {
				sudoku: currentSudoku.toJSON(),
				history: history.map(s => s.toJSON()),
				future: future.map(s => s.toJSON()),
			}
		},
	}
}
