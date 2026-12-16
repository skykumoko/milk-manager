// 保留旧接口的牛奶数组。两种食品在界面上使用相同的数量、日期和记录结构。
export function decode({ stock, history, milkExpiry, cookie }) {
    return [
        { qty: stock.length, history, expiry: milkExpiry },
        { qty: cookie.qty, history: cookie.history, expiry: cookie.expiry }
    ];
}

export function encode([milk, cookie]) {
    return {
        stock: Array(milk.qty).fill('🥛'),
        history: milk.history,
        milkExpiry: milk.expiry,
        cookie
    };
}

export const pad = n => String(n).padStart(2, '0');

export function today(date = new Date()) {
    return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function timestamp(date = new Date()) {
    return today(date) + ' ' + [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join(':');
}

export function displayTime(value) {
    // 兼容旧版中文浏览器的年月日分隔符与无秒记录。
    const parts = value.match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?[, T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!parts) return value;
    const [, year, month, date, hour, minute, second = '00'] = parts;
    return `${year}-${pad(month)}-${pad(date)} ${pad(hour)}:${minute}:${second}`;
}

export function daysLeft(item) {
    return item.expiry ? (Date.parse(item.expiry) - Date.parse(today())) / 86400000 : Infinity;
}

export function record(item, delta, time = timestamp()) {
    if (!Number.isInteger(delta) || !delta || Math.abs(delta) > 99) return '请输入 1 到 99 的整数';
    if (delta < 0 && daysLeft(item) < 0) return '已过期，请核对到期日';
    if (item.qty + delta < 0) return '库存不足';
    if (item.qty + delta > 10000) return '库存最多 10000 包';
    item.qty += delta;
    item.history.push({ type: delta < 0 ? 'drink' : 'add', amount: Math.abs(delta), time });
    item.history = item.history.slice(-50);
}

export function undo(item) {
    const last = item.history.at(-1);
    if (!last) return '暂无记录';
    const qty = item.qty + (last.type === 'add' ? -last.amount : last.amount);
    if (qty < 0 || qty > 10000) return '库存与记录不符，无法撤销';
    item.qty = qty;
    item.history.pop();
}
