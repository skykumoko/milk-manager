import { pad, today } from './inventory.mjs?v=5';

const picker = document.querySelector('#picker');

function openPicker(title, tone, content, explicitClose = false) {
    picker.className = tone;
    picker.innerHTML = `<div class="row">
        <h2 id="picker-title" class="stretch">${title}</h2>
        <button class="close" aria-label="关闭">×</button>
    </div>${content}`;
    picker.querySelector('.close').onclick = () => picker.close();
    picker.oncancel = explicitClose ? event => event.preventDefault() : null;
    picker.showModal();
}

// 到期日即时写入并保留弹窗，补录日期只在确认后回填到原表单。
export function showCalendar(title, tone, value, onPick, expiry = false) {
    const confirmButton = expiry ? '' : '<button class="primary">确定</button>';
    openPicker(title, tone, '<div class="calendar"></div>' + confirmButton, expiry);
    const host = picker.querySelector('.calendar');
    if (!expiry) {
        picker.querySelector('.primary').onclick = () => {
            onPick(value);
            picker.close();
        };
    }
    let [year, month] = (value || today()).split('-').map(Number);

    function draw() {
        const start = (new Date(year, month - 1, 1).getDay() + 6) % 7;
        const length = new Date(year, month, 0).getDate();
        const current = today();
        const prefix = year + '-' + pad(month) + '-';
        host.innerHTML = `<div class="row month">
            <button data-step="-1" aria-label="上个月" ${year === 1000 && month === 1 ? 'disabled' : ''}>‹</button>
            <strong class="stretch" aria-live="polite">${year} 年 ${month} 月</strong>
            <button data-step="1" aria-label="下个月" ${year === 9999 && month === 12 ? 'disabled' : ''}>›</button>
        </div>
        <div class="days">
            ${Array.from('一二三四五六日', d => `<span>${d}</span>`).join('')}
            ${Array.from({ length }, (_, i) => {
                const date = prefix + pad(i + 1);
                return `<button data-date="${date}" aria-label="${date}" aria-pressed="${date === value}"
                    ${date === current ? 'aria-current="date"' : ''}
                    ${i === 0 ? 'style="grid-column:' + (start + 1) + '"' : ''}>${i + 1}</button>`;
            }).join('')}
        </div>
        ${expiry ? `<div class="row shortcuts">
            <button data-date="">清除日期</button>
            <button data-date="${current}">今天</button>
        </div>` : ''}`;
    }

    host.onclick = event => {
        const button = event.target.closest('button');
        if (!button) return;
        const { date, step } = button.dataset;
        if (step) {
            const target = new Date(year, month - 1 + Number(step), 1);
            year = target.getFullYear();
            month = target.getMonth() + 1;
        } else {
            if (expiry && value !== date) onPick(date);
            value = date;
            if (date) [year, month] = date.split('-').map(Number);
        }
        draw();
    };
    draw();
}

export function showClock(tone, value, onPick) {
    openPicker('记录时间', tone, `
        <div class="row readout">
            <button data-part="0" aria-label="小时"></button>:
            <button data-part="1" aria-label="分钟"></button>
        </div>
        <div class="dial" role="group" aria-label="钟面"></div>
        <div class="row fine">
            <button data-delta="-1">−1 分钟</button><button data-delta="1">+1 分钟</button>
        </div>
        <button class="primary">确定</button>`);
    const parts = value.split(':').map(Number);
    const dial = picker.querySelector('.dial');
    const readout = picker.querySelectorAll('[data-part]');
    let part = 0;

    // 外圈 1–12，内圈 13–23、00。分钟可点选或拖动到任意刻度。
    function draw() {
        readout.forEach((button, index) => {
            button.textContent = pad(parts[index]);
            button.setAttribute('aria-pressed', index === part);
        });
        const labels = part ? Array.from({ length: 12 }, (_, i) => i * 5)
            : [12,1,2,3,4,5,6,7,8,9,10,11,0,13,14,15,16,17,18,19,20,21,22,23];
        const active = parts[part];
        const angle = active * (part ? 6 : 30);
        const length = part || (active > 0 && active <= 12) ? 42 : 27;
        dial.innerHTML = `<span class="hand" style="width:${length}%;transform:rotate(${angle - 90}deg)"></span>`
            + labels.map((n, i) => {
                const a = i * Math.PI / 6;
                const r = i < 12 ? 42 : 27;
                return `<button data-value="${n}" style="left:${50 + r * Math.sin(a)}%;top:${50 - r * Math.cos(a)}%"
                    aria-pressed="${n === active}">${pad(n)}</button>`;
            }).join('');
    }

    readout.forEach((button, i) => {
        button.onclick = () => { part = i; draw(); };
    });
    function select(event) {
        const rect = dial.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        const radius = Math.hypot(x, y);
        if (radius < 0.13) return;
        const turns = Math.atan2(x, -y) / (2 * Math.PI) + 1;
        const hour = Math.round(turns * 12) % 12;
        parts[part] = part ? Math.round(turns * 60) % 60
            : radius < 0.345 ? (hour ? hour + 12 : 0) : hour || 12;
        draw();
    }
    dial.onpointerdown = event => {
        if (!event.isPrimary) return;
        dial.setPointerCapture(event.pointerId);
        select(event);
    };
    dial.onpointermove = event => {
        if (dial.hasPointerCapture(event.pointerId)) select(event);
    };
    dial.onpointerup = event => {
        if (!dial.hasPointerCapture(event.pointerId)) return;
        select(event);
        part = 1;
        draw();
    };
    dial.onclick = event => {
        if (event.detail !== 0 || !event.target.matches('button')) return;
        parts[part] = Number(event.target.dataset.value);
        part = 1;
        draw();
    };
    picker.querySelectorAll('[data-delta]').forEach(button => {
        button.onclick = () => {
            const minutes = (parts[0] * 60 + parts[1] + Number(button.dataset.delta) + 1440) % 1440;
            parts[0] = Math.floor(minutes / 60);
            parts[1] = minutes % 60;
            part = 1;
            draw();
        };
    });
    picker.querySelector('.primary').onclick = () => {
        onPick(parts.map(pad).join(':'));
        picker.close();
    };
    draw();
}
