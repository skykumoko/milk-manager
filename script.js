import { initSync } from './sync.mjs?v=5';
import { decode, encode, daysLeft, displayTime, timestamp, record, undo } from './inventory.mjs?v=5';
import { showCalendar, showClock } from './pickers.mjs?v=8';

const app = document.querySelector('#inventory');
const sheet = document.querySelector('#sheet');
const picker = document.querySelector('#picker');
const names = ['牛奶', '早餐饼'];
const routes = ['#milk', '#cookie', '#sync'];
let items = [
    { qty: 3, expiry: '', history: [] },
    { qty: 0, expiry: '', history: [] }
];
let feedbackTimer;
let sync;

function feedback(message) {
    const notice = document.querySelector('#feedback');
    clearTimeout(feedbackTimer);
    notice.textContent = message;
    notice.hidden = false;
    feedbackTimer = setTimeout(() => { notice.hidden = true; }, 2300);
}

const icons = {
    next:'m9 6 6 6-6 6',back:'m14 5-7 7 7 7',
    date:'M4 6h16v15H4z M4 10h16 M8 3v5m8-5v5 M8 14h2m4 0h2',
    undo:'M9 6 4 11l5 5m-5-5h10q6 0 6 7',
    edit:'M14 5l5 5m-16 11 5-1L21 7l-5-5L4 15z',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
};
function icon(key) {
    return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${icons[key]}"/></svg>`;
}
function art(id) {
    return `<svg class="art" aria-hidden="true" viewBox="0 0 64 64" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.2">${id?
        '<g transform="rotate(10 32 32)" stroke="#995a28"><rect x="13" y="13" width="45" height="43" rx="11" fill="#dfa052"/><rect x="7" y="7" width="45" height="43" rx="11" fill="#ffd48b"/><rect x="12" y="12" width="35" height="33" rx="7" stroke="#db9246" fill="none" stroke-dasharray="1 4"/><path d="M22 23h.5m13 0h.5M29 29h.5m-7 6h.5m13 0h.5" stroke-width="4"/></g>':
        '<g transform="rotate(-7 32 32)" stroke="#516e91" fill="white"><path d="M12 21 21 11V5h27v7l6 10v31l-11 6H12Z"/><path d="M12 21h31l5-10H21Z" fill="#c8e6ff"/><path d="M43 21v38l11-6V22l-6-11Z" fill="#9bc9ef"/><path d="M12 49q7-5 15 0t16 0v10H12Z" fill="#c8e6ff"/><path d="M28 28q-13 14 0 15 13-1 0-15" fill="#75afe1" stroke="none"/></g>'}</svg>`;
}

function expiryLabel(item) {
    if (!item.expiry) return '未填到期日';
    const days = daysLeft(item);
    if (days < 0) return '已过期';
    if (!days) return '今天到期';
    return days === 1 ? '明天到期' : days + ' 天后到期';
}

function urgency(item) {
    const days = daysLeft(item);
    return days < 0 ? 'late' : days <= 3 ? 'soon' : '';
}

function meter(qty) {
    return `<div class="meter"><span style="width:${Math.min(100, qty * 100 / 16)}%"></span></div>`;
}

function count(item) {
    return `<span class="qty">${item.qty}</span><span class="unit">包</span>
        ${item.qty <= 3 ? '<small class="badge">需补货</small>' : ''}`;
}

function homeCard(item, id) {
    // 链接只覆盖左侧信息和详情文字，减量按钮四周留出不可点击的空白。
    return `<section class="card food tone${id}">
        <a class="row product" href="${routes[id]}">
            <span class="picture">${art(id)}</span>
            <span><strong>${names[id]}</strong><span class="amount">${count(item)}</span></span>
        </a>
        <button class="quick" data-use="1" data-id="${id}" aria-label="${names[id]}减一包"
            ${!item.qty || daysLeft(item) < 0 ? 'disabled' : ''}>-1</button>
        ${meter(item.qty)}
        <div class="row foot">
            <a class="row ${urgency(item)}" href="${routes[id]}">${icon('date')}${expiryLabel(item)}</a>
            <a class="row" href="${routes[id]}" aria-label="${names[id]}库存详情">库存详情 ${icon('next')}</a>
        </div>
    </section>`;
}

function header(title) {
    return `<header class="row"><a class="back" href="#home" aria-label="返回早餐库存管家">${icon('back')}</a><h1>${title}</h1></header>`;
}

// 固定区域内按数量缩放，以 SVG 重复图案绘制整行和余下的一行。
function stockIcons(id, qty) {
    if (!qty) return '<div class="mini"></div>';
    const rows = qty <= 4 ? 1 : qty <= 16 ? 2 : Math.round(Math.sqrt(qty / 2.5));
    const cols = Math.ceil(qty / rows);
    const last = qty - (rows - 1) * cols;
    return `<svg class="mini" aria-hidden="true" viewBox="0 0 ${Math.max(5, cols)} ${Math.max(2, rows)}" preserveAspectRatio="xMaxYMid meet">
        <defs><pattern id="pack" patternUnits="userSpaceOnUse" width="1" height="1">
            ${art(id).replace('class="art"', 'width="1" height="1"')}
        </pattern></defs>
        <path fill="url(#pack)" transform="translate(${Math.max(0, 5-cols)} ${rows === 1 ? 0.5 : 0})"
            d="M0 0H${cols}V${rows-1}H${last}V${rows}H0Z"/>
    </svg>`;
}

function details(id) {
    const item = items[id];
    const restock = id === 1
        ? [1, 2].map(boxes => ({ packs: boxes * 6, boxes }))
        : [10, 12, 16].map(packs => ({ packs }));
    const expired = daysLeft(item) < 0;
    const logs = item.history.slice(-5).reverse();
    return header(names[id] + '库存') + `<div class="tone${id}">
        <section class="card stock">
            <div class="row">
                <div class="stretch"><span class="muted">当前余量</span><div class="amount">${count(item)}</div></div>
                ${stockIcons(id, item.qty)}
            </div>
            ${meter(item.qty)}
        </section>
        <section class="card actions">
            <div class="row"><span>补货</span>${restock.map(({ packs, boxes }) => {
                const label = boxes ? `${boxes}盒（${packs}包）` : `${packs} 包`;
                return `<button data-add="${packs}">${label}</button>`;
            }).join('')}</div>
            <div class="row"><span>消耗</span>${[1,2].map(q =>
                `<button data-id="${id}" data-use="${q}" ${expired || item.qty < q ? 'disabled' : ''}>${q}包</button>`).join('')}</div>
            <div class="row tools">
                <button id="undo" ${item.history.length ? '' : 'disabled'}>${icon('undo')}撤销上一步</button>
                <button id="manual">${icon('edit')}手动补录</button>
            </div>
        </section>
        <button class="card row expiry" id="expiry" aria-haspopup="dialog">
            <strong class="stretch">保质期管理</strong>
            <span class="row ${urgency(item)}">${icon('date')}${expired ? '已过期 ' : ''}${item.expiry ? item.expiry.replaceAll('-', '.') : '选择到期日'}</span>${icon('next')}
        </button>
        <section class="card records">
            <div class="row"><h2 class="stretch">操作记录</h2><span class="muted">最近 5 条</span></div>
            ${logs.map(row => `<div class="row log"><time class="stretch"></time>
                <span>${row.type === 'add' ? '补货' : '消耗'} ${row.amount} 包</span></div>`).join('') || '<p class="center">暂无记录</p>'}
        </section>
        <button class="reset" id="reset">重置${names[id]}库存和记录</button>
    </div>`;
}

function render() {
    const id = sync === null ? 2 : routes.indexOf(location.hash);
    document.querySelector('#syncEntry').hidden = id !== -1;
    document.querySelector('#syncPanel').hidden = id !== 2;
    if (id === 2) {
        app.innerHTML = sync === null ? '<h1>同步与备份</h1>' : header('同步与备份');
        document.querySelector('#summary').textContent = sync === null ? '本机库存未知' :
            items.map((item, i) => names[i] + ' ' + item.qty + ' 包').join(' · ');
    } else if (id === -1) {
        app.innerHTML = '<header class="row title"><h1>早餐库存管家</h1></header>' + items.map(homeCard).join('');
    } else {
        app.innerHTML = details(id);
        // 历史时间可以来自用户导入的旧备份，按纯文本展示。
        app.querySelectorAll('.log time').forEach((node, index) => {
            node.textContent = displayTime(items[id].history.at(-1 - index).time);
        });
    }
}

function save() {
    sync.save();
    render();
}

function openSheet(id, title, content) {
    sheet.className = 'tone' + id;
    sheet.innerHTML = `<div class="row"><h2 id="sheet-title" class="stretch">${names[id]} · ${title}</h2>
        <button class="close" aria-label="关闭">×</button></div>${content}`;
    sheet.querySelector('.close').onclick = () => sheet.close();
    sheet.showModal();
}

function reset(id) {
    openSheet(id, '确认重置', `<p>将清空${names[id]}的库存、到期日和操作记录。已连接时会同步到云端，此操作无法撤销。</p>
        <div class="row"><button class="action" id="cancel">取消</button>
        <button class="action danger" id="confirmReset">确认重置</button></div>`);
    sheet.querySelector('#cancel').onclick = () => sheet.close();
    sheet.querySelector('#confirmReset').onclick = () => {
        sheet.close();
        items[id] = { qty: 0, expiry: '', history: [] };
        save();
        feedback('已重置' + names[id] + '库存和记录');
    };
}

function manual(id) {
    const [date, time] = timestamp().split(' ');
    openSheet(id, '手动补录', `<form>
        <label for="recordDate">记录日期</label>
        <button type="button" class="field" id="recordDate">${icon('date')}<span>${date}</span></button>
        <label for="recordTime">记录时间</label>
        <button type="button" class="field" id="recordTime">${icon('clock')}<span>${time.slice(0, 5)}</span></button>
        <fieldset>
            <legend>类型</legend>
            <div class="row kinds">
                <label><input type="radio" name="kind" value="drink" checked><span>消耗</span></label>
                <label><input type="radio" name="kind" value="add"><span>补货</span></label>
            </div>
        </fieldset>
        <label>数量（包）<input name="qty" type="number" inputmode="numeric" min="1" max="99" required value="1"></label>
        <p role="alert" class="late" hidden></p>
        <button class="primary">确认补录</button>
    </form>`);
    const form = sheet.querySelector('form');
    const dateLabel = form.querySelector('#recordDate span');
    const timeLabel = form.querySelector('#recordTime span');
    form.querySelector('#recordDate').onclick = () =>
        showCalendar('记录日期', sheet.className, dateLabel.textContent, value => { dateLabel.textContent = value; });
    form.querySelector('#recordTime').onclick = () =>
        showClock(sheet.className, timeLabel.textContent, value => { timeLabel.textContent = value; });
    form.onsubmit = event => {
        event.preventDefault();
        const delta = form.elements.qty.valueAsNumber * (form.elements.kind.value === 'add' ? 1 : -1);
        const error = record(items[id], delta, dateLabel.textContent + ' ' + timeLabel.textContent + ':00');
        if (error) {
            const message = form.querySelector('[role=alert]');
            message.hidden = false;
            message.textContent = error;
            return;
        }
        sheet.close();
        save();
    };
}

// 部分移动浏览器会把按钮外的轻触修正为按钮点击。以原始落点判断，保留键盘激活。
let missedTarget;
app.addEventListener('pointerdown', event => {
    missedTarget = null;
    const target = event.target.closest('.food a, .quick');
    if (!target || event.pointerType !== 'touch') return;
    const box = target.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) missedTarget = target;
});

app.onclick = event => {
    if (missedTarget && event.detail && missedTarget.contains(event.target)) {
        event.preventDefault();
        missedTarget = null;
        return;
    }
    const button = event.target.closest('button');
    if (!button || !sync) return;
    const data = button.dataset;
    const id = data.id === undefined ? routes.indexOf(location.hash) : Number(data.id);
    if (!items[id]) return;
    let error;
    if (button.id === 'manual') return manual(id);
    if (button.id === 'reset') return reset(id);
    if (button.id === 'expiry') {
        return showCalendar(names[id] + ' · 到期日', 'tone' + id, items[id].expiry, date => {
            items[id].expiry = date;
            save();
        }, true);
    }
    if (button.id === 'undo') error = undo(items[id]);
    else if (data.add || data.use) error = record(items[id], data.add ? Number(data.add) : -Number(data.use));
    else return;
    if (error) return feedback(error);
    save();
};

window.addEventListener('hashchange', () => {
    picker.close();
    sheet.close();
    render();
    window.scrollTo(0, 0);
});
sync = initSync(() => encode(items), data => {
    items = decode(data);
    render();
});
render();

// 跨过本地午夜时刷新到期提醒。
let lastDay = timestamp().slice(0, 10);
function checkDay() {
    const day = timestamp().slice(0, 10);
    if (day !== lastDay) {
        lastDay = day;
        render();
    }
}
document.addEventListener('visibilitychange', checkDay);
setInterval(checkDay, 30000);
