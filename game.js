// 1. URLから設定を受け取る（マス: 6〜20, コイン: 1〜8）
const params = new URLSearchParams(window.location.search);
const mode = params.get('mode') || 'cpu';       // 'cpu' or 'pvp'
const level = params.get('level') || 'strong';   // 'strong', 'normal', 'weak'

const rawCells = parseInt(params.get('cells')) || 10;
const numCells = Math.max(6, Math.min(20, rawCells)); // 6〜20に制限

const rawCoins = parseInt(params.get('coins')) || 4;
const numCoins = Math.max(1, Math.min(8, rawCoins, numCells - 1)); // 1〜8（かつマス数-1以下）に制限


// 画面表示の初期化
document.getElementById('mode-display').textContent =
  mode === 'cpu' ? `モード：CPU対戦（${level}）` : 'モード：2人対戦';

// ゲーム状態（コインは左から順に格納：{ pos: マス番号, limit: 上限k_i }）
let coins = [];
let currentPlayer = 1; // 1: プレイヤー1, 2: プレイヤー2 または CPU
let selectedCoinIndex = null;

// 2. 初期盤面の生成（条件「偶数コインの上限 < すぐ右の奇数コインの上限」を満たす）
function initGame() {
  // ランダムにコインのマス位置を決める（左端0番は最低1つ空けるように配置すると遊びやすい）
  let positions = [];
  while (positions.length < numCoins) {
    let r = Math.floor(Math.random() * (numCells - 1)) + 1;
    if (!positions.includes(r)) positions.push(r);
  }
  positions.sort((a, b) => a - b);

  // 右端から順に上限を決定（最大上限は3）
  let limits = new Array(numCoins);
  for (let i = numCoins - 1; i >= 0; i--) {
    const rankFromRight = numCoins - i; // 右から1番目, 2番目...
    if (rankFromRight % 2 === 1) {
      // 奇数コイン：2〜3（1にすると左の偶数コインが「未満」を満たせなくなるため下限2）
      limits[i] = Math.floor(Math.random() * 2) + 2;
    } else {
      // 偶数コイン：1〜rightLimit-1（すぐ右の奇数コイン未満）
      const rightLimit = limits[i + 1];
      limits[i] = Math.floor(Math.random() * (rightLimit - 1)) + 1;
    }
  }

  coins = positions.map((pos, idx) => ({ pos, limit: limits[idx] }));
  render();
}

// 各コインのすぐ左にある空きマス数を計算する関数
function getEmptySpaces() {
  return coins.map((coin, idx) => {
    const leftPos = idx === 0 ? -1 : coins[idx - 1].pos;
    return coin.pos - leftPos - 1;
  });
}

// 3. 勝敗判定値 S の計算（奇数コインだけを見る）
function calculateS() {
  const spaces = getEmptySpaces();
  let s = 0;
  for (let i = numCoins - 1; i >= 0; i -= 2) {
    // i = numCoins-1 (右から1番目), numCoins-3 (右から3番目)...
    const rem = spaces[i] % (coins[i].limit + 1);
    s ^= rem;
  }
  return s;
}

// 4. 盤面と操作ボタンの描画
function render() {
  const boardEl = document.getElementById('board');
  const controlsEl = document.getElementById('controls');
  const turnEl = document.getElementById('turn-display');

  // 手番表示の更新
  if (mode === 'cpu') {
    turnEl.textContent = currentPlayer === 1 ? '現在の手番：あなた' : '現在の手番：CPU思考中...';
  } else {
    turnEl.textContent = `現在の手番：プレイヤー${currentPlayer}`;
  }

  // 盤面の描画
  boardEl.innerHTML = '';
  for (let c = 0; c < numCells; c++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const coinIdx = coins.findIndex(coin => coin.pos === c);

    if (coinIdx !== -1) {
      const rankFromRight = numCoins - coinIdx;
      const isOdd = rankFromRight % 2 === 1;
      cell.classList.add('coin', isOdd ? 'odd-coin' : 'even-coin');
      if (coinIdx === selectedCoinIndex) cell.classList.add('selected');
      cell.textContent = coins[coinIdx].limit; // コインに上限を表示

      // 人間の手番ならクリックで選択可能
      if (!(mode === 'cpu' && currentPlayer === 2)) {
        cell.onclick = () => {
          selectedCoinIndex = coinIdx;
          render();
        };
      }
    } else {
      cell.textContent = '';
    }
    boardEl.appendChild(cell);
  }

  // 操作ボタンの描画
  controlsEl.innerHTML = '';
  if (mode === 'cpu' && currentPlayer === 2) return; // CPUの番はボタンを出さない

  if (selectedCoinIndex === null) {
    controlsEl.textContent = '動かすコインをクリックしてください（数字＝移動上限）';
  } else {
    const spaces = getEmptySpaces();
    const maxMove = Math.min(spaces[selectedCoinIndex], coins[selectedCoinIndex].limit);
    if (maxMove <= 0) {
      controlsEl.textContent = 'このコインは左に動かせません。別のコインを選んでください。';
    } else {
      for (let step = 1; step <= maxMove; step++) {
        const btn = document.createElement('button');
        btn.textContent = `左へ ${step} マス動かす`;
        btn.onclick = () => moveCoin(selectedCoinIndex, step);
        controlsEl.appendChild(btn);
      }
    }
  }
}

// 5. コインを動かす処理と決着判定
function moveCoin(coinIdx, steps) {
  coins[coinIdx].pos -= steps;
  selectedCoinIndex = null;

  // 次の人が動かせるかチェック
  const spaces = getEmptySpaces();
  const canMove = spaces.some((sp, idx) => Math.min(sp, coins[idx].limit) > 0);

  if (!canMove) {
    // 動かせなくなった人の負け ＝ 今動かした人の勝ち
    let winnerMsg = '';
    if (mode === 'cpu') {
      winnerMsg = currentPlayer === 1 ? 'あなたの勝ち！' : 'CPUの勝ち！';
    } else {
      winnerMsg = `プレイヤー${currentPlayer}の勝ち！`;
    }
    location.href = `end.html?winner=${encodeURIComponent(winnerMsg)}`;
    return;
  }

  // 手番交代
  currentPlayer = currentPlayer === 1 ? 2 : 1;
  render();

  // CPU対戦でCPUの番になったら少し待ってから自動実行
  if (mode === 'cpu' && currentPlayer === 2) {
    setTimeout(cpuTurn, 600);
  }
}

// 6. CPUの思考ルーチン（最強・ふつう・よわい）
function cpuTurn() {
  const spaces = getEmptySpaces();
  // 合法手のリストを作成
  let legalMoves = [];
  for (let i = 0; i < numCoins; i++) {
    const maxM = Math.min(spaces[i], coins[i].limit);
    for (let s = 1; s <= maxM; s++) {
      legalMoves.push({ idx: i, steps: s });
    }
  }

  // レベルに応じた手を選ぶ
  const useBest = level === 'strong' || (level === 'normal' && Math.random() < 0.5);
  if (useBest) {
    const S = calculateS();
    if (S !== 0) {
      // 最上位ビット（MSB）を求める
      const msb = 1 << (31 - Math.clz32(S));
      for (let i = numCoins - 1; i >= 0; i -= 2) {
        const r = spaces[i] % (coins[i].limit + 1);
        if ((r & msb) !== 0) {
          const targetRem = r ^ S;
          const moveSteps = r - targetRem;
          moveCoin(i, moveSteps);
          return;
        }
      }
    } else {
      // S === 0（負け局面）のときは1マスだけ動かして長引かせる（偶数コイン優先）
      const slowMove = legalMoves.find(m => (numCoins - m.idx) % 2 === 0 && m.steps === 1)
                    || legalMoves.find(m => m.steps === 1);
      if (slowMove) {
        moveCoin(slowMove.idx, slowMove.steps);
        return;
      }
    }
  }

  // ランダム手（よわいモード / normalのランダム時）
  const randMove = legalMoves[Math.floor(Math.random() * legalMoves.length)];
  moveCoin(randMove.idx, randMove.steps);
}

// ゲーム開始
initGame();