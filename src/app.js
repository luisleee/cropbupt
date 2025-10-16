// app.js - 原生 JS 实现环形遮罩裁剪

const previewCanvas = document.getElementById("previewCanvas");
const ctx = previewCanvas.getContext("2d", { alpha: true });

const fileInput = document.getElementById("bgFile");
const scaleRange = document.getElementById("scaleRange");
const scaleValue = document.getElementById("scaleValue");
const resetBtn = document.getElementById("resetBtn");
const downloadBtn = document.getElementById("downloadBtn");

const zoomInBtn = document.getElementById('zoomInBtn');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const bgColorInput = document.getElementById('bgColor');
const transparentBGInput = document.getElementById('trans');


const defaultBGColor = "#fff";

// 需要准备的遮罩文件名（与 index.html 同目录）
const MASK_SRC = "/ring-mask.png";

let maskImg = new Image();
maskImg.crossOrigin = "anonymous";
maskImg.src = MASK_SRC;

let bgImg = null;

// 当前状态：偏移（相对于 canvas 左上角），缩放
let state = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
};

// 拖动状态
let dragging = false;
let dragStart = { x: 0, y: 0 };
let offsetStart = { x: 0, y: 0 };

// 是否已经加载遮罩并检测了洞（中心）是透明还是不透明
let maskReady = false;
let holeIsTransparent = true; // 如果遮罩中间为透明洞，那么为 true

maskImg.onload = function () {
    // 设置画布为遮罩大小
    previewCanvas.width = maskImg.width;
    previewCanvas.height = maskImg.height;

    // 检测遮罩中间区域 alpha，判断是否为透明洞
    detectMaskHoleTransparency();

    maskReady = true;
    // 先把默认 canvas 清空并绘制遮罩（没有背景时仅显示灰底+遮罩）
    drawPreview();
};

maskImg.onerror = function () {
    alert("无法加载遮罩图片 ring-mask.png，请检查文件是否存在且可访问。");
};

// 上传背景
fileInput.addEventListener("change", function (e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = function () {
        bgImg = img;
        // 初始化缩放与偏移，使背景图片至少覆盖遮罩画布区域
        initStateForBg();
        drawPreview();
        downloadBtn.disabled = false;
        // revoke object URL later
        URL.revokeObjectURL(url);
    };
    img.onerror = function () {
        alert("无法读取上传的图片，请选择有效的图片文件。");
        URL.revokeObjectURL(url);
    };
    img.src = url;
});

// 初始化偏移与缩放：使背景至少覆盖画布（遮罩）区域，并居中
function initStateForBg() {
    if (!bgImg || !maskReady) return;
    const cw = previewCanvas.width,
        ch = previewCanvas.height;
    // scale to cover
    const sx = cw / bgImg.width;
    const sy = ch / bgImg.height;
    const scale = Math.max(sx, sy);
    state.scale = scale;
    // center
    const drawW = bgImg.width * state.scale;
    const drawH = bgImg.height * state.scale;
    state.offsetX = (cw - drawW) / 2;
    state.offsetY = (ch - drawH) / 2;

    // set slider default and UI
    scaleRange.value = state.scale.toFixed(2);
    scaleValue.textContent = parseFloat(state.scale).toFixed(2);
}

// 滑块调整缩放
scaleRange.addEventListener("input", function (e) {
    const oldScale = state.scale;
    const newScale = parseFloat(e.target.value);
    if (!bgImg) {
        // 更新显示数值即可
        state.scale = newScale;
        scaleValue.textContent = newScale.toFixed(2);
        return;
    }

    // 为了更好的体验：以画布中心为缩放中心（也可以以鼠标位置缩放）
    const cw = previewCanvas.width,
        ch = previewCanvas.height;
    const centerX = cw / 2;
    const centerY = ch / 2;

    // 将当前偏移及缩放调整以保留画布中心点的位置不变
    // 公式：在缩放变化时 newOffset = center - (center - oldOffset) * (newScale/oldScale)
    const ratio = newScale / oldScale;
    state.offsetX = centerX - (centerX - state.offsetX) * ratio;
    state.offsetY = centerY - (centerY - state.offsetY) * ratio;

    state.scale = newScale;
    scaleValue.textContent = newScale.toFixed(2);
    drawPreview();
});

// zoom in/out
zoomInBtn.addEventListener('click', function () {
  changeScaleByFactor(1.1);
});
zoomOutBtn.addEventListener('click', function () {
  changeScaleByFactor(1 / 1.1);
});

// bgcolor change
bgColorInput.addEventListener('input', drawPreview);
transparentBGInput.addEventListener('change', drawPreview);

function changeScaleByFactor(factor) {
  const oldScale = state.scale;
  const newScale = Math.max(0.05, Math.min(10, oldScale * factor));
  state.scale = newScale;
  // 以画布中心为缩放中心
  const cw = previewCanvas.width, ch = previewCanvas.height;
  const centerX = cw / 2, centerY = ch / 2;
  const ratio = newScale / oldScale;
  state.offsetX = centerX - (centerX - state.offsetX) * ratio;
  state.offsetY = centerY - (centerY - state.offsetY) * ratio;
  scaleRange.value = newScale.toFixed(2);
  scaleValue.textContent = newScale.toFixed(2);
  drawPreview();
}

// 鼠标/触摸拖动平移
previewCanvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    dragging = true;
    previewCanvas.setPointerCapture(e.pointerId);
    dragStart.x = e.clientX;
    dragStart.y = e.clientY;
    offsetStart.x = state.offsetX;
    offsetStart.y = state.offsetY;
});

previewCanvas.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    state.offsetX = offsetStart.x + dx;
    state.offsetY = offsetStart.y + dy;
    drawPreview();
});

previewCanvas.addEventListener("pointerup", function (e) {
    dragging = false;
    try {
        previewCanvas.releasePointerCapture(e.pointerId);
    } catch (err) {}
});
previewCanvas.addEventListener("pointercancel", function (e) {
    dragging = false;
    try {
        previewCanvas.releasePointerCapture(e.pointerId);
    } catch (err) {}
});

// 重置按钮
resetBtn.addEventListener("click", function () {
    if (!maskReady) return;
    if (bgImg) {
        initStateForBg();
    } else {
        state = { scale: 1, offsetX: 0, offsetY: 0 };
        scaleRange.value = state.scale;
        scaleValue.textContent = state.scale.toFixed(2);
    }
    drawPreview();
});

// 下载导出
downloadBtn.addEventListener("click", function () {
    if (!maskReady) {
        alert("遮罩未加载完毕");
        return;
    }
    if (!bgImg) {
        alert("请先上传背景图片");
        return;
    }
    const outDataUrl = generateFinalImage();
    // 触发下载
    const a = document.createElement("a");
    a.href = outDataUrl;
    a.download = "ring-cropped.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
});

// 绘制预览（背景 + 遮罩）
function drawPreview() {
    const cw = previewCanvas.width,
        ch = previewCanvas.height;
    // 清空（保留透明）
    ctx.clearRect(0, 0, cw, ch);
    
    if (!transparentBGInput.checked) {
      ctx.fillStyle = bgColorInput.value || defaultBGColor;
      ctx.fillRect(0, 0, cw, ch);
    }

    if (bgImg) {
        // 绘制背景（按当前缩放与偏移）
        const dw = bgImg.width * state.scale;
        const dh = bgImg.height * state.scale;
        ctx.drawImage(bgImg, state.offsetX, state.offsetY, dw, dh);
    }

    // 将遮罩绘制在顶层作为裁剪框预览（不改变 canvas 内容）
    if (maskReady) {
        ctx.drawImage(maskImg, 0, 0);
    }
}

// 生成最终图像（返回 dataURL）
function generateFinalImage() {
    const cw = previewCanvas.width,
        ch = previewCanvas.height;

    // 离屏 canvas: 绘制背景（按当前缩放/偏移），再根据 mask alpha 保留区域（如果需要反转则反转），最后绘制遮罩图以包含环形边框
    const off = document.createElement("canvas");
    off.width = cw;
    off.height = ch;
    const offCtx = off.getContext("2d", { alpha: true });

    // 1) 绘制背景
    offCtx.clearRect(0, 0, cw, ch);

    if (!transparentBGInput.checked) {
      offCtx.fillStyle = bgColorInput.value || defaultBGColor;
      offCtx.fillRect(0, 0, cw, ch);
    }

    const dw = bgImg.width * state.scale;
    const dh = bgImg.height * state.scale;
    offCtx.drawImage(bgImg, state.offsetX, state.offsetY, dw, dh);

    // 2) 根据 mask 的 alpha 来保留区域
    // 我们需要一个临时 canvas 来修改 mask alpha（可反转）
    const tmp = document.createElement("canvas");
    tmp.width = cw;
    tmp.height = ch;
    const tmpCtx = tmp.getContext("2d", { alpha: true });
    tmpCtx.clearRect(0, 0, cw, ch);
    tmpCtx.drawImage(maskImg, 0, 0);

    // 读取 mask 像素
    const maskData = tmpCtx.getImageData(0, 0, cw, ch);
    const data = maskData.data;

    // 根据 holeIsTransparent 决定是否反转 alpha：
    // 如果 mask 中间为透明洞（holeIsTransparent = true），我们想保留洞内的背景，因此反转 alpha。
    // 反转后的 alpha 值写回一个新的 ImageData，然后使用 destination-in 保留背景中 alpha>0 的部分。
    const outMask = tmpCtx.createImageData(cw, ch);
    const outData = outMask.data;
    for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3]; // mask alpha
        const newAlpha = holeIsTransparent ? 255 - a : a;
        outData[i] = 0;
        outData[i + 1] = 0;
        outData[i + 2] = 0;
        outData[i + 3] = newAlpha;
    }
    // put 修改后的 alpha 到 tmpCtx
    tmpCtx.putImageData(outMask, 0, 0);

    // 使用 destination-in：保留 offCtx 已有像素与 tmpCtx（mask）的交集（即 mask alpha>0 的区域）
    offCtx.globalCompositeOperation = "destination-in";
    offCtx.drawImage(tmp, 0, 0);
    offCtx.globalCompositeOperation = "source-over";

    // 3) 再绘制原始遮罩在上面（以显示环形边框）
    offCtx.drawImage(maskImg, 0, 0);

    // 得到 PNG DataURL
    const dataUrl = off.toDataURL("image/png");
    return dataUrl;
}

// 检测遮罩中间区域的 alpha 是否接近透明，以判断是否为“中间透明洞”的遮罩
function detectMaskHoleTransparency() {
    // 使用临时 canvas 读取 mask 中心像素 alpha
    const w = maskImg.width,
        h = maskImg.height;
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext("2d", { alpha: true });
    tctx.drawImage(maskImg, 0, 0);
    const imgd = tctx.getImageData(0, 0, w, h);
    const data = imgd.data;

    // 检查中心区域（例如中心 1/6 宽高区域）的平均 alpha
    const boxW = Math.max(2, Math.floor(w / 6));
    const boxH = Math.max(2, Math.floor(h / 6));
    const startX = Math.floor((w - boxW) / 2);
    const startY = Math.floor((h - boxH) / 2);

    let sumAlpha = 0,
        count = 0;
    for (let y = startY; y < startY + boxH; y++) {
        for (let x = startX; x < startX + boxW; x++) {
            const idx = (y * w + x) * 4;
            sumAlpha += data[idx + 3];
            count++;
        }
    }
    const avg = sumAlpha / count;
    // 如果平均 alpha 很小（例如 <20），认为中心是透明洞
    holeIsTransparent = avg < 20;
    // console.log('mask center avg alpha', avg, 'holeIsTransparent', holeIsTransparent);
}

// 页面首次渲染（如果 mask 已加载，则 drawPreview 已在 mask.onload 中调用）
// 若 mask尚未加载，等待 mask.onload。
