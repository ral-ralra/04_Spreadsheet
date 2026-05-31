/* =========================================================
   Vanilla SpreadSheet - script.js
   순수 자바스크립트로 만든 간단한 스프레드시트 로직입니다.
   초보자가 이해하기 쉽도록 함수를 역할별로 나누고 주석을 많이 달았습니다.
   ========================================================= */


/* ---------------------------------------------------------
   [1] DOM 요소 선택
   - HTML에서 우리가 제어해야 하는 요소들을 미리 변수에 담아둡니다.
   --------------------------------------------------------- */
var gridEl          = document.getElementById("grid");            // 표(table) 본체
var cellIndicatorEl = document.getElementById("cell-indicator");  // 선택 셀 좌표 배지

// 추가 버튼 (행 / 열 / 셀)
var addRowBtn       = document.getElementById("add-row-btn");
var addColBtn       = document.getElementById("add-col-btn");
var addCellBtn      = document.getElementById("add-cell-btn");

// 삭제 버튼 (행 / 열 / 셀)
var delRowBtn       = document.getElementById("del-row-btn");
var delColBtn       = document.getElementById("del-col-btn");
var delCellBtn      = document.getElementById("del-cell-btn");

var undoBtn         = document.getElementById("undo-btn");        // 실행취소 버튼
var redoBtn         = document.getElementById("redo-btn");        // 다시실행 버튼
var resetBtn        = document.getElementById("reset-btn");       // 초기화 버튼
var exportBtn       = document.getElementById("export-btn");      // Export 버튼
var sheetTitleEl    = document.getElementById("sheet-title");     // 시트 제목 입력칸


/* ---------------------------------------------------------
   [2] 상수 & 상태(state)
   --------------------------------------------------------- */
var STORAGE_KEY   = "vanillaSpreadsheetData"; // 저장 key
var DEFAULT_ROWS  = 5;                          // 기본 행 수 (5개로 변경)
var DEFAULT_COLS  = 5;                          // 기본 열 수 (5개로 변경)
var DEFAULT_TITLE = "제목없음";                 // 기본 시트 제목

// 앱의 핵심 상태. data는 2차원 배열입니다. 예: data[행][열]
var state = {
  rows: DEFAULT_ROWS,
  cols: DEFAULT_COLS,
  data: [],
  title: DEFAULT_TITLE
};

// 현재 선택(포커스)된 셀의 좌표를 기억해 둡니다. (없으면 null)
var selected = null; // 예: { row: 0, col: 0 }

// 현재 셀을 "편집 중"인지 여부.
// - 셀에 포커스만 한 상태(선택)는 false  -> 방향키로 셀 이동 가능
// - 셀에 글자를 입력하기 시작하면 true   -> 방향키는 글자 커서 이동(셀 이동 X)
// (엑셀처럼 편집 중에는 방향키가 셀을 넘나들지 않게 하기 위한 값입니다.)
var editing = false;


/* ---------------------------------------------------------
   [2-1] 실행취소(undo) / 다시실행(redo)용 기록 보관소
   - undoStack : 변경 직전의 상태들을 차곡차곡 쌓아둡니다.
   - redoStack : 실행취소로 되돌린 상태들을 보관합니다.
   --------------------------------------------------------- */
var undoStack = [];
var redoStack = [];
var MAX_HISTORY = 100; // 너무 많이 쌓이지 않도록 최대 100개까지만 보관

// 셀 한 칸을 편집하는 동안, 편집 시작 직전 상태를 임시로 보관합니다.
var focusSnapshot   = null;  // 셀에 포커스가 들어온 순간의 상태(문자열)
var pushedThisFocus = false; // 이번 편집에서 이미 기록을 남겼는지 여부


/* ---------------------------------------------------------
   [3] 초기 데이터 생성: createEmptyData()
   - 주어진 행/열 개수만큼 빈 문자열("")로 채워진 2차원 배열을 만듭니다.
   --------------------------------------------------------- */
function createEmptyData(rows, cols) {
  var result = [];
  for (var r = 0; r < rows; r++) {
    var rowArr = [];
    for (var c = 0; c < cols; c++) {
      rowArr.push("");
    }
    result.push(rowArr);
  }
  return result;
}


/* ---------------------------------------------------------
   [4] 열 이름 만들기: getColumnName()
   - 0 -> "A", 25 -> "Z", 26 -> "AA" 처럼 엑셀과 동일한 열 이름을 만듭니다.
   --------------------------------------------------------- */
function getColumnName(index) {
  var name = "";
  index = index + 1; // 1부터 세는 방식으로 변환 (A=1)
  while (index > 0) {
    var remainder = (index - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    index = Math.floor((index - 1) / 26);
  }
  return name;
}


/* =========================================================
   [5] 실행취소 / 다시실행 (Undo / Redo)
   ========================================================= */

/* 현재 상태를 문자열로 복사해서 반환합니다. (깊은 복사) */
function snapshot() {
  return JSON.stringify({
    rows: state.rows,
    cols: state.cols,
    data: state.data,
    title: state.title
  });
}

/* 문자열로 저장해둔 상태를 다시 state에 되돌립니다. */
function restore(str) {
  var parsed = JSON.parse(str);
  state.rows  = parsed.rows;
  state.cols  = parsed.cols;
  state.data  = parsed.data;
  state.title = parsed.title;
}

/* 변경 "직전"의 상태를 기록 보관소(undoStack)에 넣습니다.
   - 어떤 변경이든 일어나기 전에 호출하면 됩니다.
   - 새 변경이 생기면 redoStack은 의미가 없어지므로 비웁니다. */
function pushHistory(snap) {
  undoStack.push(snap != null ? snap : snapshot());
  if (undoStack.length > MAX_HISTORY) {
    undoStack.shift(); // 가장 오래된 기록 제거
  }
  redoStack = [];
  updateHistoryButtons();
}

/* 실행취소: 직전 상태로 되돌립니다. */
function undo() {
  if (undoStack.length === 0) return;
  redoStack.push(snapshot());   // 지금 상태는 다시실행을 위해 보관
  restore(undoStack.pop());     // 직전 상태로 복원
  afterHistoryChange();
}

/* 다시실행: 실행취소로 되돌린 것을 다시 앞으로 돌립니다. */
function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(snapshot());
  restore(redoStack.pop());
  afterHistoryChange();
}

/* undo/redo 후 공통 처리: 선택 해제, 저장, 화면/제목 갱신 */
function afterHistoryChange() {
  selected = null;
  cellIndicatorEl.textContent = "-"; // 선택이 없을 때는 "-" 표시
  saveToLocalStorage();
  renderGrid();
  syncTitleInput();
  updateHistoryButtons();
}

/* 실행취소/다시실행 버튼을 더 누를 게 없으면 비활성화합니다. */
function updateHistoryButtons() {
  undoBtn.disabled = (undoStack.length === 0);
  redoBtn.disabled = (redoStack.length === 0);
}


/* =========================================================
   [6] 그리드 렌더링
   ========================================================= */
function renderGrid() {
  gridEl.innerHTML = ""; // 기존 표 비우기

  /* (6-1) 머리글 행(thead): 좌상단 모서리 + 열 헤더(A, B, C ...) */
  var thead = document.createElement("thead");
  var headerRow = document.createElement("tr");

  var corner = document.createElement("th");
  corner.className = "corner";
  headerRow.appendChild(corner);

  for (var c = 0; c < state.cols; c++) {
    var colTh = document.createElement("th");
    colTh.textContent = getColumnName(c);
    colTh.dataset.col = c;
    headerRow.appendChild(colTh);
  }
  thead.appendChild(headerRow);
  gridEl.appendChild(thead);

  /* (6-2) 본문(tbody): 행 헤더(1,2,3...) + 데이터 셀(input) */
  var tbody = document.createElement("tbody");

  for (var r = 0; r < state.rows; r++) {
    var tr = document.createElement("tr");

    var rowTh = document.createElement("th");
    rowTh.className = "row-header";
    rowTh.textContent = r + 1;
    rowTh.dataset.row = r;
    tr.appendChild(rowTh);

    for (var c2 = 0; c2 < state.cols; c2++) {
      var td = document.createElement("td");
      td.dataset.row = r;
      td.dataset.col = c2;

      var input = document.createElement("input");
      input.type = "text";
      input.value = state.data[r][c2];
      input.dataset.row = r;
      input.dataset.col = c2;

      td.appendChild(input);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  gridEl.appendChild(tbody);

  // 표를 다시 그렸으면, 선택했던 셀이 있다면 다시 강조해 줍니다.
  if (selected) {
    highlightSelection(selected.row, selected.col);
  }
}


/* =========================================================
   [7] 셀 선택 / 강조 / 긴 내용 표시
   ========================================================= */

/* 셀에 포커스가 들어오면 호출됩니다. */
function handleCellFocus(row, col) {
  selected = { row: row, col: col };

  // 좌표 표시: 열이름 + 행번호 (예: A1, C5)
  cellIndicatorEl.textContent = getColumnName(col) + (row + 1);

  highlightSelection(row, col);

  // 셀을 벗어난 긴 내용도 전부 보이도록, 현재 글자 길이에 맞춰 너비를 계산해 적용합니다.
  var input = getInput(row, col);
  if (input) {
    input.scrollLeft = 0; // 글자의 시작 부분부터 보이게
    updateCellWidth(input);
  }
}

/* 선택한 셀과 그 행/열 헤더만 강조합니다. (이전 강조는 모두 제거) */
function highlightSelection(row, col) {
  var allHeaders = gridEl.querySelectorAll("th");
  for (var i = 0; i < allHeaders.length; i++) {
    allHeaders[i].classList.remove("highlight");
  }

  var allCells = gridEl.querySelectorAll("td");
  for (var j = 0; j < allCells.length; j++) {
    allCells[j].classList.remove("selected");
  }

  var colHeader = gridEl.querySelector('thead th[data-col="' + col + '"]');
  if (colHeader) colHeader.classList.add("highlight");

  var rowHeader = gridEl.querySelector('tbody th[data-row="' + row + '"]');
  if (rowHeader) rowHeader.classList.add("highlight");

  var cell = gridEl.querySelector('td[data-row="' + row + '"][data-col="' + col + '"]');
  if (cell) cell.classList.add("selected");
}

/* ---------------------------------------------------------
   셀 너비 자동 조절 (현재 텍스트 길이에 맞게 매번 새로 계산)
   - 핵심: "누적 증가"가 아니라, 항상 "현재 셀 값"만 보고 너비를 다시 계산합니다.
     그래서 글자를 지우면 너비도 즉시 줄어들고, 비면 기본 너비로 돌아갑니다.
   --------------------------------------------------------- */

// 셀의 최소(기본) 너비. CSS의 .grid td input 기본 너비(110px)와 맞춥니다.
var MIN_CELL_WIDTH = 110;

// 텍스트의 실제 렌더링 폭을 재기 위한 canvas 컨텍스트(한 번만 만들어 재사용).
var _measureCtx = null;
function getMeasureContext() {
  if (!_measureCtx) {
    var canvas = document.createElement("canvas");
    _measureCtx = canvas.getContext("2d");
    // 셀 입력칸과 동일한 글꼴/크기로 맞춰야 정확히 측정됩니다.
    // (style.css: font-size 14px, body font-family 와 동일)
    _measureCtx.font = '14px "Segoe UI", "Malgun Gothic", sans-serif';
  }
  return _measureCtx;
}

/* 주어진 텍스트가 차지하는 픽셀 너비를 계산합니다.
   - canvas.measureText 로 실제 렌더링 폭을 재고, 좌우 여백(패딩+여유)을 더합니다.
   - 최소 너비(MIN_CELL_WIDTH)보다 작아지지 않게 합니다. */
function calculateCellWidth(text) {
  var ctx = getMeasureContext();
  var textWidth = ctx.measureText(text || "").width;
  // CSS 패딩(좌우 6px = 12px) + 커서/여유 공간을 더해줍니다.
  return Math.max(MIN_CELL_WIDTH, Math.ceil(textWidth) + 16);
}

/* 현재 편집 중인 입력칸 하나만 골라 너비를 다시 계산해 적용합니다.
   - 전체 그리드를 다시 그리지 않고, 이 셀의 style.width 만 바꿉니다. */
function updateCellWidth(input) {
  if (!input) return;
  input.style.width = calculateCellWidth(input.value) + "px";
}

/* 입력칸 너비를 기본값으로 되돌립니다. (style.width 제거 -> CSS 기본 110px) */
function resetCellWidth(input) {
  if (input) input.style.width = "";
}

/* 특정 좌표의 입력칸(input) 요소를 찾아 반환합니다. */
function getInput(row, col) {
  return gridEl.querySelector('input[data-row="' + row + '"][data-col="' + col + '"]');
}

/* 특정 좌표의 셀에 포커스를 줍니다. (없으면 아무 일도 하지 않음) */
function focusCell(row, col) {
  var input = getInput(row, col);
  if (input) input.focus();
}


/* =========================================================
   [8] 셀 입력 -> 데이터 갱신 + 자동 저장
   ========================================================= */
function updateCellData(row, col, value) {
  // 이번 편집에서 아직 기록을 남기지 않았다면, "편집 직전 상태"를 기록합니다.
  // (한 칸을 여러 글자 입력해도 실행취소는 한 번에 되돌아가게 하기 위함)
  if (!pushedThisFocus) {
    pushHistory(focusSnapshot);
    pushedThisFocus = true;
  }
  state.data[row][col] = value; // 내부 2차원 배열 갱신
  saveToLocalStorage();          // 입력 즉시 자동 저장
}


/* =========================================================
   [9] 행 / 열 / 셀  추가 · 삭제
   - "선택된 위치"를 기준으로 동작합니다. (선택이 없으면 맨 끝 기준)
   ========================================================= */

/* 구조 변경(추가/삭제) 후 공통 처리: 저장 -> 다시 그리기 -> 선택 셀 포커스 */
function afterStructuralChange() {
  saveToLocalStorage();
  renderGrid();
  if (selected) focusCell(selected.row, selected.col);
}

/* 행 추가: 선택한 행 "아래"에 새 행을 끼워 넣습니다. (선택 없으면 맨 아래) */
function addRow() {
  pushHistory();
  var idx = selected ? selected.row + 1 : state.rows;
  var newRow = [];
  for (var c = 0; c < state.cols; c++) newRow.push("");
  state.data.splice(idx, 0, newRow);
  state.rows++;
  afterStructuralChange();
}

/* 행 삭제: 선택한 행을 삭제합니다. (선택 없으면 맨 아래 행) 최소 1행 유지 */
function deleteRow() {
  if (state.rows <= 1) { alert("행은 최소 1개 이상 있어야 합니다."); return; }
  pushHistory();
  var idx = selected ? selected.row : state.rows - 1;
  state.data.splice(idx, 1);
  state.rows--;
  if (selected && selected.row >= state.rows) selected.row = state.rows - 1;
  afterStructuralChange();
}

/* 열 추가: 선택한 열 "오른쪽"에 새 열을 끼워 넣습니다. (선택 없으면 맨 오른쪽) */
function addColumn() {
  pushHistory();
  var idx = selected ? selected.col + 1 : state.cols;
  for (var r = 0; r < state.rows; r++) state.data[r].splice(idx, 0, "");
  state.cols++;
  afterStructuralChange();
}

/* 열 삭제: 선택한 열을 삭제합니다. (선택 없으면 맨 오른쪽 열) 최소 1열 유지 */
function deleteColumn() {
  if (state.cols <= 1) { alert("열은 최소 1개 이상 있어야 합니다."); return; }
  pushHistory();
  var idx = selected ? selected.col : state.cols - 1;
  for (var r = 0; r < state.rows; r++) state.data[r].splice(idx, 1);
  state.cols--;
  if (selected && selected.col >= state.cols) selected.col = state.cols - 1;
  afterStructuralChange();
}

/* 셀 추가:
   - 현재 선택된 셀 위치에 빈 셀을 삽입하고, 같은 행의 오른쪽 데이터들을 한 칸씩 오른쪽으로 민다.
   - 만약 그 행의 마지막 칸에 값이 들어 있으면, 데이터가 밀려나 사라지지 않도록
     먼저 전체에 열을 하나 추가해서 공간을 확보한다. (마지막 열이 부족할 때만 추가) */
function addCell() {
  if (!selected) { alert("먼저 셀을 선택해 주세요."); return; }
  pushHistory();
  var r = selected.row, c = selected.col;

  // 마지막 칸에 값이 있으면(밀어내면 사라질 상황) 전체 열을 하나 늘려 공간을 확보합니다.
  var lastValue = state.data[r][state.cols - 1];
  if (lastValue !== "" && lastValue != null) {
    for (var i = 0; i < state.rows; i++) {
      state.data[i].push(""); // 모든 행 끝에 빈 칸 추가 (표 모양 유지)
    }
    state.cols++;
  }

  state.data[r].splice(c, 0, ""); // 선택 위치에 빈 셀 삽입 (오른쪽으로 한 칸씩 밀림)
  state.data[r].pop();            // 늘어난 행 길이를 다시 맞추기 위해 맨 끝(빈) 칸 제거
  afterStructuralChange();
}

/* 셀 삭제: 선택한 칸을 지우고, 그 행의 나머지를 왼쪽으로 한 칸 당깁니다.
   (행 너비 유지를 위해 맨 끝에 빈 칸을 하나 채웁니다.) */
function deleteCell() {
  if (!selected) { alert("먼저 셀을 선택해 주세요."); return; }
  pushHistory();
  var r = selected.row, c = selected.col;
  state.data[r].splice(c, 1); // 선택한 셀 제거
  state.data[r].push("");     // 행 너비 유지를 위해 맨 끝에 빈 칸 추가
  afterStructuralChange();
}


/* =========================================================
   [10] 키보드 이동 (방향키 / 엔터 / Tab) + 가장자리 자동 확장
   - 엑셀처럼, 마지막 행/열에서 더 이동하려 하면 행/열이 자동으로 생성됩니다.
   ========================================================= */

/* 현재 위치에서 dr(행), dc(열) 만큼 이동한 셀로 포커스를 옮깁니다.
   범위를 벗어나지 않도록 0 ~ 마지막 칸 사이로 값을 제한(clamp)합니다. */
function moveSelection(row, col, dr, dc) {
  var nr = Math.min(Math.max(row + dr, 0), state.rows - 1);
  var nc = Math.min(Math.max(col + dc, 0), state.cols - 1);
  focusCell(nr, nc);
}

/* 목표 행이 아직 없으면(마지막 행을 넘어가면) 행을 하나 자동 생성합니다.
   - 기존 addRow()를 재사용하므로 localStorage 저장 + 실행취소 이력이 자동 포함됩니다.
   - 새로 생긴 행을 잠깐 강조해 줍니다. */
function ensureRowExists(targetRow) {
  if (targetRow > state.rows - 1) {
    addRow();                        // 선택된(마지막) 행 아래에 새 행 추가
    highlightNewRow(state.rows - 1); // 방금 추가된 행(맨 아래) 강조
  }
}

/* 목표 열이 아직 없으면(마지막 열을 넘어가면) 열을 하나 자동 생성합니다.
   - 기존 addColumn()을 재사용하므로 저장 + 실행취소 이력이 자동 포함됩니다. */
function ensureColumnExists(targetCol) {
  if (targetCol > state.cols - 1) {
    addColumn();                        // 선택된(마지막) 열 오른쪽에 새 열 추가
    highlightNewColumn(state.cols - 1); // 방금 추가된 열(맨 오른쪽) 강조
  }
}

/* 방향키 처리: 편집 중이 아닐 때만 셀을 이동합니다. */
function handleArrowNavigation(key, row, col) {
  if (key === "ArrowUp") {
    // 위로 이동 (1행이면 clamp 때문에 더 올라가지 않음)
    moveSelection(row, col, -1, 0);
  } else if (key === "ArrowDown") {
    // 마지막 행이면 새 행을 만든 뒤 아래로 이동
    if (row === state.rows - 1) ensureRowExists(row + 1);
    moveSelection(row, col, 1, 0);
  } else if (key === "ArrowLeft") {
    // 왼쪽으로 이동 (A열이면 clamp 때문에 더 왼쪽으로 가지 않음)
    moveSelection(row, col, 0, -1);
  } else if (key === "ArrowRight") {
    // 마지막 열이면 새 열을 만든 뒤 오른쪽으로 이동
    if (col === state.cols - 1) ensureColumnExists(col + 1);
    moveSelection(row, col, 0, 1);
  }
}

/* 엔터 처리: 아래 칸으로 이동하며, 마지막 행이면 새 행을 자동 생성합니다. */
function handleEnterNavigation(row, col) {
  if (row === state.rows - 1) ensureRowExists(row + 1);
  moveSelection(row, col, 1, 0);
}

/* Tab 처리: 오른쪽 칸으로 이동하며, 마지막 열이면 새 열을 자동 생성합니다.
   - Shift+Tab 이면 왼쪽으로 이동합니다. (A열에서는 더 가지 않음) */
function handleTabNavigation(row, col, withShift) {
  if (withShift) {
    moveSelection(row, col, 0, -1);
  } else {
    if (col === state.cols - 1) ensureColumnExists(col + 1);
    moveSelection(row, col, 0, 1);
  }
}

/* 입력칸에서 키보드를 눌렀을 때의 처리 */
function handleKeyDown(e) {
  var t = e.target;
  if (t.tagName !== "INPUT") return;

  // 한글 등 IME로 글자를 조합하는 중에는 이동시키지 않습니다. (글자 입력 방해 방지)
  if (e.isComposing || e.keyCode === 229) return;

  var row = Number(t.dataset.row);
  var col = Number(t.dataset.col);

  if (e.key === "Enter") {
    // 엔터/Tab은 편집을 끝내고 이동하는 동작이므로 편집 중에도 동작합니다.
    e.preventDefault();
    handleEnterNavigation(row, col);
  } else if (e.key === "Tab") {
    e.preventDefault();
    handleTabNavigation(row, col, e.shiftKey);
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown" ||
             e.key === "ArrowLeft" || e.key === "ArrowRight") {
    // 편집 중이면 방향키는 셀 이동이 아니라 "글자 커서 이동"으로 둡니다. (엑셀처럼)
    if (editing) return;
    e.preventDefault();
    handleArrowNavigation(e.key, row, col);
  }
}

/* =========================================================
   [10-1] 새로 생성된 행/열을 잠깐 강조 (0.3초 정도 부드럽게)
   ========================================================= */

/* 새로 추가된 행을 잠깐 강조합니다. */
function highlightNewRow(rowIndex) {
  // 행 헤더 + 그 행의 모든 셀을 찾습니다.
  var cells = gridEl.querySelectorAll(
    'tbody th[data-row="' + rowIndex + '"], td[data-row="' + rowIndex + '"]'
  );
  flashCells(cells);
}

/* 새로 추가된 열을 잠깐 강조합니다. */
function highlightNewColumn(colIndex) {
  // 열 헤더 + 그 열의 모든 셀을 찾습니다.
  var cells = gridEl.querySelectorAll(
    'thead th[data-col="' + colIndex + '"], td[data-col="' + colIndex + '"]'
  );
  flashCells(cells);
}

/* 주어진 칸들에 깜빡임 효과 클래스를 잠깐 붙였다가 떼어냅니다. */
function flashCells(cells) {
  for (var i = 0; i < cells.length; i++) {
    cells[i].classList.add("flash-new");
  }
  // 0.3초 효과가 끝난 뒤(여유 있게 0.4초) 클래스를 제거합니다.
  setTimeout(function () {
    for (var j = 0; j < cells.length; j++) {
      cells[j].classList.remove("flash-new");
    }
  }, 400);
}


/* =========================================================
   [11] 붙여넣기 (외부에서 복사한 표를 그대로 붙여넣기)
   - 엑셀/구글시트에서 복사하면 "탭(\t)"으로 열, "줄바꿈"으로 행이 구분됩니다.
   - 붙여넣을 공간이 부족하면 행/열을 자동으로 늘립니다.
   ========================================================= */
function handlePaste(e) {
  var clipboard = e.clipboardData || window.clipboardData;
  if (!clipboard) return;

  var text = clipboard.getData("text");
  if (text == null) return;

  // 줄바꿈 문자를 통일하고, 맨 끝의 불필요한 줄바꿈 하나를 제거합니다.
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (text.charAt(text.length - 1) === "\n") {
    text = text.slice(0, -1);
  }

  // 줄 단위(행) -> 탭 단위(열) 로 쪼갭니다.
  var rows = text.split("\n").map(function (line) {
    return line.split("\t");
  });

  // 값이 한 칸뿐이면(단순 텍스트) 기본 붙여넣기에 맡깁니다.
  if (rows.length === 1 && rows[0].length === 1) {
    return;
  }

  e.preventDefault(); // 표 형태이므로 우리가 직접 처리

  var start = selected || { row: 0, col: 0 };

  pushHistory(); // 붙여넣기 전 상태 기록 (실행취소 가능)

  // 붙여넣을 데이터의 최대 열 개수 계산
  var maxCols = 0;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].length > maxCols) maxCols = rows[i].length;
  }

  // 필요한 만큼 행/열을 자동으로 늘립니다.
  ensureSize(start.row + rows.length, start.col + maxCols);

  // 값 채워 넣기
  for (var ri = 0; ri < rows.length; ri++) {
    for (var ci = 0; ci < rows[ri].length; ci++) {
      state.data[start.row + ri][start.col + ci] = rows[ri][ci];
    }
  }

  saveToLocalStorage();
  renderGrid();
  focusCell(start.row, start.col);
}

/* 최소 rows행 cols열이 되도록 데이터 배열을 확장합니다. (자동 생성) */
function ensureSize(rows, cols) {
  // 부족한 행 추가
  while (state.rows < rows) {
    var newRow = [];
    for (var c = 0; c < state.cols; c++) newRow.push("");
    state.data.push(newRow);
    state.rows++;
  }
  // 부족한 열 추가 (모든 행에 빈 칸 추가)
  if (cols > state.cols) {
    var add = cols - state.cols;
    for (var r = 0; r < state.rows; r++) {
      for (var k = 0; k < add; k++) state.data[r].push("");
    }
    state.cols = cols;
  }
}


/* =========================================================
   [12] 시트 제목
   ========================================================= */

/* state.title 값을 입력칸에 반영합니다. */
function syncTitleInput() {
  sheetTitleEl.value = state.title;
}

/* 제목을 다 지우고 포커스를 벗어나면 "제목없음"으로 되돌립니다. */
function handleTitleBlur() {
  if (state.title.trim() === "") {
    state.title = DEFAULT_TITLE;
    sheetTitleEl.value = DEFAULT_TITLE;
    saveToLocalStorage();
  }
}


/* =========================================================
   [13] 초기화 (Reset)
   ========================================================= */
function resetSheet() {
  // 확인 메시지를 보여주고, 사용자가 취소하면 아무 일도 하지 않습니다.
  var ok = confirm("정말 초기화하시겠습니까?\n입력한 모든 데이터가 삭제됩니다.");
  if (!ok) return;

  pushHistory(); // 초기화도 실행취소로 되돌릴 수 있게 기록

  state.rows  = DEFAULT_ROWS;
  state.cols  = DEFAULT_COLS;
  state.data  = createEmptyData(DEFAULT_ROWS, DEFAULT_COLS);
  state.title = DEFAULT_TITLE;

  selected = null;
  cellIndicatorEl.textContent = "-"; // 선택이 없을 때는 "-" 표시

  saveToLocalStorage();
  renderGrid();
  syncTitleInput();
}


/* =========================================================
   [14] localStorage 저장 / 불러오기
   ========================================================= */
function saveToLocalStorage() {
  var payload = {
    rows: state.rows,
    cols: state.cols,
    data: state.data,
    title: state.title
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function loadFromLocalStorage() {
  var saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return false;

  try {
    var parsed = JSON.parse(saved);
    if (parsed && parsed.rows && parsed.cols && parsed.data) {
      state.rows  = parsed.rows;
      state.cols  = parsed.cols;
      state.data  = parsed.data;
      // 예전에 저장된 데이터에는 title이 없을 수 있으니 기본값을 사용합니다.
      state.title = parsed.title || DEFAULT_TITLE;
      return true;
    }
    return false;
  } catch (e) {
    console.error("저장된 데이터를 불러오지 못했습니다:", e);
    return false;
  }
}


/* 제목을 안전한 "파일명"으로 변환합니다. (한글 제목은 그대로 유지)
   - 앞뒤 공백을 제거합니다.
   - Windows 파일명에 쓸 수 없는 금지문자( < > : " / \ | ? * )만 제거합니다.
   - 결과가 비면(제목이 없거나 금지문자뿐이면) "제목없음"을 반환합니다.

   예) " 건축:견적표 "      -> "건축견적표"
       "공사 물량 산출서"   -> "공사 물량 산출서"  (한글/공백 유지)
       ""                  -> "제목없음" */
function makeSafeFileName(title) {
  var name = (title || "").trim();          // (1) 앞뒤 공백 제거

  name = name.replace(/[<>:"/\\|?*]/g, "");  // (2) 금지문자 제거
  name = name.trim();                        //     제거 후 남은 공백도 정리

  if (name === "") name = DEFAULT_TITLE;     // (3) 비어 있으면 "제목없음"

  return name;
}

/* =========================================================
   [15] Excel 파일 생성
   - 다운로드 파일명은 "현재 제목 + .xlsx" 로 만듭니다.
   - 시트(탭) 이름은 Google Spreadsheet 업로드 호환성을 위해 항상 "Sheet1" 로 고정합니다.
     (시트명에 한글/특수문자가 들어가면 일부 환경에서 가져오기가 실패할 수 있어서입니다.)
   ========================================================= */
function exportToExcel() {
  if (typeof XLSX === "undefined") {
    alert("엑셀 라이브러리(SheetJS)를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.");
    return;
  }

  // (1) 데이터를 "직사각형"으로 정리한 뒤 워크시트로 만듭니다.
  //     - 행/열 추가·삭제 과정에서 행 길이가 들쭉날쭉해졌을 수 있어, 빈칸("")으로 채워 맞춥니다.
  //     - 비어 있으면(0행/0열) 시트에 범위(dimension)가 없어 Google Spreadsheet가
  //       "업로드할 수 없다"며 거부하므로, 최소 1칸은 반드시 만들어 줍니다.
  var rows = Math.max(state.rows, 1);
  var cols = Math.max(state.cols, 1);
  var cleanData = [];
  for (var r = 0; r < rows; r++) {
    var rowArr = [];
    for (var c = 0; c < cols; c++) {
      var v = (state.data[r] && state.data[r][c] != null) ? String(state.data[r][c]) : "";
      rowArr.push(v);
    }
    cleanData.push(rowArr);
  }

  var worksheet = XLSX.utils.aoa_to_sheet(cleanData);

  // (2) 새 워크북 생성
  var workbook = XLSX.utils.book_new();

  // (3) 시트(탭) 이름은 항상 "Sheet1" 로 고정 (제목 기반 X)
  XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");

  // (4) 파일명은 현재 제목을 그대로 사용합니다. (금지문자만 제거, 한글 유지)
  //     예) 제목 "건축 견적표" -> "건축 견적표.xlsx", 비어 있으면 "제목없음.xlsx"
  var fileName = makeSafeFileName(state.title) + ".xlsx";

  // (5) 워크북을 "실제 바이트(Uint8Array)"로 만듭니다.
  //     - XLSX.writeFile()을 바로 쓰는 대신, 바이트 배열을 직접 만들어 다운로드합니다.
  //     - 이렇게 하면 일부 브라우저에서 파일이 깨져(잘못된 인코딩으로) 저장되는 문제를 막아,
  //       Google Spreadsheet가 정상적인 .xlsx로 인식합니다.
  var wbArray = XLSX.write(workbook, { bookType: "xlsx", type: "array" });

  // (6) 올바른 엑셀 MIME 타입으로 Blob을 만들고, 링크 클릭으로 다운로드합니다.
  var blob = new Blob([wbArray], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  var url = URL.createObjectURL(blob);
  var link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();

  // (7) 사용이 끝난 임시 링크와 URL을 정리합니다.
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}


/* =========================================================
   [17] 이벤트 연결
   ========================================================= */
function setupEvents() {
  /* (17-1) 제목줄 버튼: 초기화 / Export */
  resetBtn.addEventListener("click", resetSheet);
  exportBtn.addEventListener("click", exportToExcel);

  /* (17-2) 추가 / 삭제 버튼 (드롭다운 없이 바로 연결) */
  addRowBtn.addEventListener("click", addRow);
  addColBtn.addEventListener("click", addColumn);
  addCellBtn.addEventListener("click", addCell);
  delRowBtn.addEventListener("click", deleteRow);
  delColBtn.addEventListener("click", deleteColumn);
  delCellBtn.addEventListener("click", deleteCell);

  /* (17-3) 실행취소 / 다시실행 */
  undoBtn.addEventListener("click", undo);
  redoBtn.addEventListener("click", redo);

  /* (17-4) 시트 제목 편집 */
  sheetTitleEl.addEventListener("input", function () {
    state.title = sheetTitleEl.value;
    saveToLocalStorage();
  });
  sheetTitleEl.addEventListener("blur", handleTitleBlur);

  /* (17-5) 그리드(셀) 관련 이벤트 - 이벤트 위임 방식
     셀은 다시 그려질 때마다 새로 만들어지므로, 표 전체에 한 번만 연결합니다. */

  // 셀에 포커스가 들어올 때: 편집 직전 상태 기록 준비 + 좌표 표시/강조
  gridEl.addEventListener("focusin", function (e) {
    if (e.target.tagName !== "INPUT") return;
    focusSnapshot = snapshot(); // 편집 직전 상태 보관
    pushedThisFocus = false;
    editing = false;            // 포커스만 한 상태(선택) -> 방향키로 셀 이동 가능
    handleCellFocus(Number(e.target.dataset.row), Number(e.target.dataset.col));
  });

  // 셀 내용이 바뀔 때: 데이터 갱신 + 자동 저장 + (현재 셀만) 너비 재계산
  // - input 이벤트는 글자 입력/삭제(Backspace, Delete) 모두에서 발생하므로,
  //   지울 때도 현재 값 기준으로 너비가 즉시 줄어듭니다. (전체 리렌더링 X)
  gridEl.addEventListener("input", function (e) {
    if (e.target.tagName !== "INPUT") return;
    editing = true;             // 글자를 입력하기 시작했으므로 "편집 중" 상태로 전환
    updateCellData(Number(e.target.dataset.row), Number(e.target.dataset.col), e.target.value);
    updateCellWidth(e.target);  // 현재 텍스트 길이에 맞게 이 셀의 너비만 갱신
  });

  // 셀에서 포커스가 빠지면 너비를 기본값으로 되돌립니다.
  gridEl.addEventListener("focusout", function (e) {
    if (e.target.tagName === "INPUT") resetCellWidth(e.target);
  });

  // 키보드 이동(방향키 / 엔터)
  gridEl.addEventListener("keydown", handleKeyDown);

  // 붙여넣기
  gridEl.addEventListener("paste", handlePaste);
}


/* =========================================================
   [18] 앱 시작
   ========================================================= */
function init() {
  var loaded = loadFromLocalStorage();

  if (!loaded) {
    state.rows  = DEFAULT_ROWS;
    state.cols  = DEFAULT_COLS;
    state.data  = createEmptyData(DEFAULT_ROWS, DEFAULT_COLS);
    state.title = DEFAULT_TITLE;
  }

  renderGrid();          // 화면에 표 그리기
  syncTitleInput();      // 시트 제목 칸에 현재 제목 반영
  setupEvents();         // 모든 이벤트 연결
  updateHistoryButtons();// 실행취소/다시실행 버튼 상태 초기화
}

// 페이지가 열리면 init()을 실행합니다.
init();
