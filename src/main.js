import { Solar, Lunar } from 'lunar-javascript';
import './style.css';
import { readOpenAIResponse } from './openai-stream.js';

const STORAGE_KEY = 'xuanheng-bazi-charts';
const DEEPSEEK_KEY = 'xuanheng-deepseek-api-key';
const PROVIDER_KEY = 'xuanheng-ai-provider';
const OPENAI_MODEL_KEY = 'xuanheng-openai-model';
const openaiModels = [
  { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', tier: '旗舰 · 费用较高' },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', tier: '均衡' },
  { id: 'gpt-5.4-mini', name: 'GPT-5.4 mini', tier: '经济' }
];
const savedModel = localStorage.getItem(OPENAI_MODEL_KEY);
const providers = {
  deepseek: {
    name: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/chat/completions',
    model: 'deepseek-v4-flash'
  },
  openai: {
    name: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/responses'
  }
};
const GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const WUXING = {甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水',子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水'};
const YANG_GAN = new Set(['甲','丙','戊','庚','壬']);
const HIDDEN = {子:['癸'],丑:['己','癸','辛'],寅:['甲','丙','戊'],卯:['乙'],辰:['戊','乙','癸'],巳:['丙','庚','戊'],午:['丁','己'],未:['己','丁','乙'],申:['庚','壬','戊'],酉:['辛'],戌:['戊','辛','丁'],亥:['壬','甲']};
const TEN_GOD = {same:'比肩',sameOpp:'劫财',produce:'食神',produceOpp:'伤官',produced:'偏印',producedOpp:'正印',control:'偏财',controlOpp:'正财',controlled:'七杀',controlledOpp:'正官'};
const ELEMENT_TONE = {木:'wood',火:'fire',土:'earth',金:'metal',水:'water'};

const state = {
  chart: null,
  saved: loadSaved(),
  provider: localStorage.getItem(PROVIDER_KEY) === 'openai' ? 'openai' : 'deepseek',
  openaiModel: openaiModels.find(model => model.id === savedModel) ?? openaiModels[0],
  keys: { deepseek: localStorage.getItem(DEEPSEEK_KEY) || '', openai: '' }
};

document.querySelector('#app').innerHTML = `
  <div class="grain"></div>
  <header class="topbar"><a class="brand" href="#top"><span class="brand-mark">玄</span><span><b>玄衡</b><small>BAZI MINGLI</small></span></a><nav><a href="#calculator">开始排盘</a><a href="#saved">我的命盘</a><button class="ghost-button" id="open-settings">AI 设置</button></nav></header>
  <main id="top">
    <section class="hero"><div class="eyebrow"><span class="dot"></span>东方时间观 · 四柱命理工具</div><h1>把出生时刻，<em>还原成一张命盘。</em></h1><p>以节气为界，排出年、月、日、时四柱。保存属于你的命盘，再用 DeepSeek 或 OpenAI 将传统术语翻译成清晰、克制的生活提示。</p><div class="hero-meta"><span>阳历 · 农历</span><i></i><span>五行 · 十神 · 大运</span><i></i><span>仅供文化参考</span></div></section>
    <section class="workspace" id="calculator">
      <aside class="panel form-panel"><div class="section-kicker">01 / 输入出生信息</div><h2>先找到你的时间坐标</h2><p class="muted">信息只保存在这台设备的浏览器中，不会自动上传。</p><form id="bazi-form">
        <label>姓名 <span>可选</span><input name="name" placeholder="例如：林知夏" maxlength="20" /></label>
        <div class="two-col"><label>性别<select name="gender"><option value="女">女</option><option value="男">男</option></select></label><label>历法<select name="calendar"><option value="solar">阳历（公历）</option><option value="lunar">农历（阴历）</option></select></label></div>
        <div id="solar-fields"><label>出生日期 <input type="date" name="solarDate" required /></label></div>
        <div id="lunar-fields" class="hidden"><div class="three-col"><label>农历年<input name="lunarYear" type="number" min="1900" max="2100" placeholder="1990" /></label><label>农历月<select name="lunarMonth">${Array.from({length:12},(_,i)=>`<option value="${i+1}">${i+1}月</option>`).join('')}</select></label><label>农历日<input name="lunarDay" type="number" min="1" max="30" placeholder="初一" /></label></div><label class="check-line"><input type="checkbox" name="leapMonth" /> 闰月</label></div>
        <label>出生时间 <span>北京时间</span><input type="time" name="time" value="12:00" required /></label>
        <label>出生地点 <span>用于记录与提示</span><input name="place" placeholder="例如：浙江省杭州市" maxlength="40" /></label>
        <button class="primary-button" type="submit"><span>开始排盘</span><b>→</b></button>
      </form></aside>
      <section class="panel result-panel" id="result"><div class="empty-state"><div class="empty-orbit"><span>命</span></div><h2>你的命盘会在这里展开</h2><p>填写出生信息后，查看四柱、五行结构与大运走势。</p><div class="empty-line"></div><small>传统命理不是确定性的预言。请把它当作自我观察的一种语言。</small></div></section>
    </section>
    <section id="saved" class="saved-section"><div class="section-kicker">02 / 已保存命盘</div><div class="saved-heading"><h2>留住每一次自我观察</h2><span id="saved-count"></span></div><div id="saved-list" class="saved-list"></div></section>
  </main>
  <footer><span>玄衡 · XUANHENG BAZI</span><span>命理分析仅供传统文化学习与娱乐参考</span></footer>
  <dialog id="settings-dialog" aria-labelledby="settings-title">
    <form method="dialog" id="settings-form">
      <button type="button" class="close-dialog" aria-label="关闭">×</button>
      <div class="section-kicker">AI / API</div>
      <h2 id="settings-title">连接你的分析助手</h2>
      <label>解读服务
        <select id="ai-provider" autofocus>
          <option value="deepseek">DeepSeek</option>
          <option value="openai">OpenAI</option>
        </select>
      </label>
      <div id="deepseek-fields">
        <label>DeepSeek API Key<input type="password" id="deepseek-key" placeholder="sk-..." autocomplete="off" /></label>
        <p class="muted">密钥保存在当前浏览器中。清空后保存即可移除。</p>
      </div>
      <div id="openai-fields" hidden>
        <label>OpenAI 模型
          <select id="openai-model">
            ${openaiModels.map(model => `<option value="${model.id}">${model.name} · ${model.tier}</option>`).join('')}
          </select>
        </label>
        <label>OpenAI API Key<input type="password" id="openai-key" placeholder="sk-..." autocomplete="off" /></label>
        <div class="model-check">
          <button type="button" id="check-model" class="text-button">检查模型访问</button>
          <span id="model-status" role="status">仅向 OpenAI 查询模型，不发送命盘。</span>
        </div>
        <p class="muted">已启用流式解读。浏览器会记住模型，密钥仅在当前页面有效，刷新后需重新输入。</p>
      </div>
      <p class="muted">点击解读时，浏览器会将密钥和命盘数据直接发送给所选服务商，可能产生 API 费用。姓名和出生地点不会发送。</p>
      <div class="dialog-actions">
        <button type="button" class="ghost-button">取消</button>
        <button type="submit" class="primary-button">保存设置</button>
      </div>
    </form>
  </dialog>
`;

const form = document.querySelector('#bazi-form');
form.elements.solarDate.value = new Date().toISOString().slice(0,10);
form.elements.calendar.addEventListener('change', () => { document.querySelector('#solar-fields').classList.toggle('hidden', form.elements.calendar.value !== 'solar'); document.querySelector('#lunar-fields').classList.toggle('hidden', form.elements.calendar.value === 'solar'); });
form.addEventListener('submit', (event) => { event.preventDefault(); try { state.chart = makeChart(new FormData(form)); renderChart(); } catch (error) { showToast(error.message || '请检查出生信息'); } });
const settings = document.querySelector('#settings-dialog');
const providerSelect = document.querySelector('#ai-provider');
const modelSelect = document.querySelector('#openai-model');
const keyFields = {
  deepseek: document.querySelector('#deepseek-key'),
  openai: document.querySelector('#openai-key')
};

function readingLabel() {
  return state.provider === 'openai' ? 'OpenAI 流式解读' : 'DeepSeek 解读';
}

const checkButton = document.querySelector('#check-model');
const modelStatus = document.querySelector('#model-status');
let modelCheck;
function resetModelCheck() {
  modelCheck?.abort();
  modelCheck = null;
  checkButton.disabled = false;
  modelStatus.textContent = '仅向 OpenAI 查询模型，不发送命盘。';
}

checkButton.addEventListener('click', async () => {
  const key = keyFields.openai.value.trim();
  if (!key) {
    modelStatus.textContent = '请先填写 OpenAI API Key。';
    keyFields.openai.focus();
    return;
  }
  const model = openaiModels[modelSelect.selectedIndex];
  const controller = new AbortController();
  modelCheck = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  checkButton.disabled = true;
  modelStatus.textContent = '正在查询…';
  try {
    const response = await fetch(`https://api.openai.com/v1/models/${model.id}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal, redirect: 'error', cache: 'no-store'
    });
    const hints = {
      401: '密钥验证失败，请检查密钥。',
      403: '请检查密钥的模型读取权限和服务地区。',
      404: '未找到此模型或当前项目无权访问，请切换模型。',
      429: '请求受限，请检查账户额度或稍后再试。'
    };
    const found = response.ok && (await response.json()).id === model.id;
    if (controller !== modelCheck) return;
    modelStatus.textContent = found
      ? `已查到 ${model.name}。尚未测试生成权限和额度。`
      : `HTTP ${response.status} · ${hints[response.status] || '未能确认模型，请稍后再试。'}`;
  } catch {
    if (controller === modelCheck) {
      modelStatus.textContent = controller.signal.aborted
        ? '连接 OpenAI 超过 15 秒，请检查网络。'
        : '无法查询模型，请检查网络和密钥格式。';
    }
  } finally {
    clearTimeout(timeout);
    if (controller === modelCheck) {
      modelCheck = null;
      checkButton.disabled = false;
    }
  }
});
modelSelect.addEventListener('change', resetModelCheck);
keyFields.openai.addEventListener('input', resetModelCheck);

function updateSettingsFields() {
  resetModelCheck();
  modelSelect.disabled = providerSelect.value !== 'openai';
  for (const [id, input] of Object.entries(keyFields)) {
    input.disabled = id !== providerSelect.value;
    document.querySelector(`#${id}-fields`).hidden = input.disabled;
  }
}

function openSettings() {
  providerSelect.value = state.provider;
  modelSelect.value = state.openaiModel.id;
  for (const [id, input] of Object.entries(keyFields)) input.value = state.keys[id];
  updateSettingsFields();
  settings.showModal();
  if (!state.keys[state.provider]) keyFields[state.provider].focus();
}

document.querySelector('#open-settings').addEventListener('click', openSettings);
providerSelect.addEventListener('change', updateSettingsFields);
settings.querySelectorAll('.close-dialog, .dialog-actions .ghost-button').forEach(button => {
  button.addEventListener('click', () => settings.close());
});
settings.addEventListener('close', () => {
  resetModelCheck();
  for (const input of Object.values(keyFields)) input.value = '';
});
document.querySelector('#settings-form').addEventListener('submit', () => {
  const id = providerSelect.value;
  const key = keyFields[id].value.trim();
  state.provider = id;
  state.keys[id] = key;
  localStorage.setItem(PROVIDER_KEY, id);
  if (id === 'deepseek') {
    if (key) localStorage.setItem(DEEPSEEK_KEY, key);
    else localStorage.removeItem(DEEPSEEK_KEY);
  } else {
    state.openaiModel = openaiModels[modelSelect.selectedIndex];
    localStorage.setItem(OPENAI_MODEL_KEY, state.openaiModel.id);
  }
  const label = document.querySelector('#analysis-label');
  if (label) label.textContent = readingLabel();
  showToast(key ? `${providers[id].name} 设置已保存` : `尚未配置 ${providers[id].name} API Key`);
});
renderSaved();

function makeChart(data) {
  const name = String(data.get('name') || '').trim() || '未命名命盘';
  const gender = data.get('gender');
  const calendar = data.get('calendar');
  const time = String(data.get('time') || '12:00').split(':').map(Number);
  let solar;
  if (calendar === 'solar') {
    const date = String(data.get('solarDate') || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('请选择有效的阳历出生日期');
    const [year, month, day] = date.split('-').map(Number);
    solar = Solar.fromYmdHms(year, month, day, time[0], time[1], 0);
  } else {
    const year = Number(data.get('lunarYear')), month = Number(data.get('lunarMonth')), day = Number(data.get('lunarDay'));
    if (!year || !day || day > 30) throw new Error('请填写有效的农历日期');
    solar = Lunar.fromYmdHms(data.get('leapMonth') ? -year : year, month, day, time[0], time[1], 0).getSolar();
  }
  const lunar = solar.getLunar();
  const eight = lunar.getEightChar();
  const pillars = [
    pillar('年柱', eight.getYearGan(), eight.getYearZhi()),
    pillar('月柱', eight.getMonthGan(), eight.getMonthZhi()),
    pillar('日柱', eight.getDayGan(), eight.getDayZhi()),
    pillar('时柱', eight.getTimeGan(), eight.getTimeZhi())
  ];
  const dayMaster = pillars[2].gan;
  const elements = countElements(pillars);
  const luck = buildLuck(eight, gender, solar);
  return { id: crypto.randomUUID(), name, gender, place: String(data.get('place') || '未填写'), calendar, solar: solar.toYmdHms(), lunar: `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`, pillars, dayMaster, elements, luck, createdAt: new Date().toISOString(), notes: '' };
}

function pillar(label, gan, zhi) { return { label, gan, zhi, element: WUXING[gan], hidden: HIDDEN[zhi] || [] }; }
function countElements(pillars) { const counts = {木:0,火:0,土:0,金:0,水:0}; pillars.forEach(p => { counts[WUXING[p.gan]] += 1; counts[WUXING[p.zhi]] += 1; p.hidden.forEach(h => counts[WUXING[h]] += 0.35); }); return counts; }
function buildLuck(eight, gender, solar) {
  const yun = eight.getYun(gender === '男' ? 1 : 0);
  const daYun = yun.getDaYun(9).slice(1);
  const currentYear = new Date().getFullYear();
  return daYun.map(item => ({ age: `${item.getStartAge()}–${item.getEndAge()}岁`, value: item.getGanZhi(), years: `${item.getStartYear()}–${item.getEndYear()}`, active: currentYear >= item.getStartYear() && currentYear <= item.getEndYear() }));
}

let activeReading;

function renderChart() {
  activeReading?.abort();
  const c = state.chart;
  document.querySelector('#result').innerHTML = `<div class="chart-header"><div><div class="section-kicker">命盘结果 / ${escapeHtml(c.solar.slice(0,10))}</div><h2>${escapeHtml(c.name)} <span>${c.gender} · ${escapeHtml(c.place)}</span></h2><p class="muted">阳历 ${c.solar.slice(0,16).replace('T',' ')}　·　农历 ${escapeHtml(c.lunar)}</p></div><div class="chart-actions"><button class="ghost-button" id="save-chart">保存命盘</button><button class="primary-button small" id="ai-analysis"><span id="analysis-label">${readingLabel()}</span> <b>↗</b></button></div></div>
    <div class="pillars">${c.pillars.map(p => `<div class="pillar-card"><span class="pillar-label">${p.label}</span><strong class="${ELEMENT_TONE[p.element]}">${p.gan}</strong><strong class="${ELEMENT_TONE[WUXING[p.zhi]]}">${p.zhi}</strong><small>${p.element} · 藏${p.hidden.join('、')}</small></div>`).join('')}</div>
    <div class="result-grid"><div class="insight-card"><div class="card-title">日主 <span>DAY MASTER</span></div><div class="master-symbol ${ELEMENT_TONE[WUXING[c.dayMaster]]}">${c.dayMaster}</div><h3>${WUXING[c.dayMaster]} · ${YANG_GAN.has(c.dayMaster) ? '阳' : '阴'}性</h3><p>日柱天干是命盘的中心。接下来从得令、得地、得势三个角度观察日主强弱。</p></div><div class="insight-card elements-card"><div class="card-title">五行结构 <span>ELEMENTS</span></div>${Object.entries(c.elements).map(([key,value]) => `<div class="element-row"><b>${key}</b><div class="bar"><i class="${ELEMENT_TONE[key]}" style="width:${Math.min(100, value/2.1*100)}%"></i></div><span>${value.toFixed(1)}</span></div>`).join('')}<small class="card-foot">藏干按辅助权重计入 · 仅作结构参考</small></div></div>
    <div class="luck-card"><div class="card-title">大运排列 <span>MAJOR CYCLES</span><small>顺逆排 · 每十年一运</small></div><div class="luck-track">${c.luck.map(l => `<div class="luck-item ${l.active?'active':''}"><b>${l.value}</b><span>${l.age}</span><small>${l.years}</small></div>`).join('')}</div></div>
    <div class="analysis-preview"><div><div class="card-title">命理分析 <span>READING</span></div><h3>让复杂术语，回到你的生活语境</h3><p>基于四柱、五行、十神与大运，生成一份中性、可读、带有不确定性边界的传统文化解读，并给出未来 30 天与 90 天的近期建议。</p></div><button class="text-button" id="scroll-settings">AI 设置 <b>→</b></button></div><div id="ai-output"></div>`;
  document.querySelector('#save-chart').addEventListener('click', () => saveChart(c));
  document.querySelector('#ai-analysis').addEventListener('click', requestAiAnalysis);
  document.querySelector('#scroll-settings').addEventListener('click', openSettings);
}

async function requestAiAnalysis() {
  const output = document.querySelector('#ai-output');
  const provider = providers[state.provider];
  const isOpenAI = state.provider === 'openai';
  const model = isOpenAI ? state.openaiModel.id : provider.model;
  const readingTitle = isOpenAI ? `OpenAI · ${state.openaiModel.name}` : provider.name;
  const apiKey = state.keys[state.provider];
  if (!apiKey) { openSettings(); return; }
  const button = document.querySelector('#ai-analysis');
  button.disabled = true;
  output.innerHTML = `
    <div class="loading-card">
      <div><span class="spinner"></span><span class="reading-stage" role="status">正在连接 ${provider.name}…</span> <span class="elapsed"></span></div>
      <button type="button" class="ghost-button">停止</button>
    </div>
    <div class="ai-card" hidden>
      <div class="card-title">${readingTitle} <span>AI 辅助解读</span></div>
      <div class="markdown streaming"></div>
      <small>提示：AI 解读可能有误，请将其作为传统文化视角下的自我观察材料。</small>
    </div>`;
  const loading = output.querySelector('.loading-card');
  const stage = loading.querySelector('.reading-stage');
  const elapsed = loading.querySelector('.elapsed');
  const card = output.querySelector('.ai-card');
  const markdown = card.querySelector('.markdown');
  const started = Date.now();
  const clock = setInterval(() => {
    elapsed.textContent = `${Math.floor((Date.now() - started) / 1000)} 秒`;
  }, 1000);
  if (loading.getBoundingClientRect().bottom > window.innerHeight) {
    output.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const { gender, solar, lunar, pillars, dayMaster, elements, luck } = state.chart;
  const chartData = { gender, solar, lunar, pillars, dayMaster, elements, luck };
  const currentDate = new Date().toLocaleDateString('zh-CN');
  const prompt = `你是一位谨慎的中国传统命理文化研究者。请基于以下已排好的八字，输出中文分析，使用“倾向、可能、有迹象”等措辞，不做绝对预测，不给医疗/财务确定建议。当前日期是${currentDate}。结构必须包括：日主强弱、五行结构、十神关系、大运提示、事业/关系/身心建议、近期建议、3条可用于自我观察的历史事件校准问题。近期建议请单独使用“近期建议（未来30天）”和“近期建议（未来90天）”两个小标题，分别给出事业/学习、关系沟通、作息与身心、可执行行动、需要留意的风险各1-2条，建议要具体但不要制造焦虑，也不要声称能确定预测结果。明确说明仅供传统文化学习与娱乐参考。\n命盘：${JSON.stringify(chartData)}`;
  const instructions = '你输出温和、克制、结构清晰的中文传统文化分析。';
  const body = isOpenAI
    ? { model, instructions, input: prompt, store: false, stream: true }
    : {
        model,
        messages: [
          { role: 'system', content: instructions },
          { role: 'user', content: prompt }
        ],
        temperature: 0.7,
        stream: false
      };
  const controller = new AbortController();
  activeReading = controller;
  let timeout, timedOut = false, connected = false;
  function armTimeout(ms) {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ms);
  }
  // Allow time for initial reasoning. Once text arrives, only time out a stalled stream.
  armTimeout(isOpenAI ? 300000 : 60000);
  loading.querySelector('button').addEventListener('click', () => controller.abort());
  const liveText = markdown.appendChild(document.createTextNode(''));
  function appendText(delta) {
    if (!delta) return;
    if (card.hidden) {
      card.hidden = false;
      stage.textContent = '正在生成解读…';
    }
    liveText.appendData(delta);
    armTimeout(180000);
  }
  try {
    const response = await fetch(provider.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: controller.signal
    });
    if (!response.ok) {
      // Authentication errors can echo part of the key. Never display raw API errors.
      const hints = {
        401: '请检查 API Key 是否正确。',
        402: '请检查账户余额。',
        403: isOpenAI ? '请检查账户权限和服务地区，或在「AI 设置」切换模型。' : '请检查账户权限或服务可用地区。',
        404: isOpenAI ? '该模型不可用，请在「AI 设置」切换模型。' : `请确认账户可以使用 ${model}。`,
        429: '请检查 API 额度或稍后重试。'
      };
      throw new Error(`请求失败（HTTP ${response.status}）。${hints[response.status] || '请稍后重试。'}`);
    }
    connected = true;
    stage.textContent = '已连接，等待解读正文…';
    const text = isOpenAI
      ? await readOpenAIResponse(response, appendText)
      : (await response.json())?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new Error('未返回有效解读，请稍后重试。');
    card.hidden = false;
    markdown.innerHTML = formatText(text);
  } catch (error) {
    const partial = liveText.data.trim().length > 0;
    let message = error.message;
    if (controller.signal.aborted) {
      if (!timedOut) message = '已停止接收。';
      else if (partial) message = '连续 3 分钟未收到新文字，已停止接收。';
      else if (!isOpenAI) message = 'DeepSeek 等待 60 秒后超时。';
      else message = connected
        ? '已连接，但等待 5 分钟仍未收到正文。可在「AI 设置」切换模型。'
        : '等待 5 分钟仍未收到响应。请在「AI 设置」检查模型访问及网络。';
    } else if (error instanceof TypeError) {
      message = partial ? '连接中断。' : '连接失败，请检查网络或密钥格式。';
    } else if (error instanceof SyntaxError) {
      message = '响应格式异常。';
    }
    if (partial) {
      markdown.innerHTML = formatText(liveText.data);
      message += '已保留本次收到的部分解读。';
    } else {
      card.remove();
    }
    const notice = document.createElement('div');
    notice.className = 'error-card';
    notice.setAttribute('role', 'status');
    notice.textContent = `${readingTitle} ${message}`;
    output.prepend(notice);
  } finally {
    clearTimeout(timeout);
    clearInterval(clock);
    loading.remove();
    markdown.classList.remove('streaming');
    if (activeReading === controller) activeReading = null;
    button.disabled = false;
  }
}

function saveChart(chart) { state.saved = [chart, ...state.saved.filter(item => item.id !== chart.id)].slice(0,12); localStorage.setItem(STORAGE_KEY, JSON.stringify(state.saved)); renderSaved(); showToast('命盘已保存在本地'); }
function loadSaved() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; } }
function renderSaved() { const list = document.querySelector('#saved-list'); document.querySelector('#saved-count').textContent = `${state.saved.length} / 12`; if (!state.saved.length) { list.innerHTML = '<div class="saved-empty">还没有保存的命盘。完成一次排盘后，点击“保存命盘”即可在这里找到它。</div>'; return; } list.innerHTML = state.saved.map(c => `<button class="saved-item" data-id="${c.id}"><span class="saved-avatar">${escapeHtml((c.name||'命').slice(0,1))}</span><span><b>${escapeHtml(c.name)}</b><small>${escapeHtml(c.solar.slice(0,10))} · ${c.gender} · ${escapeHtml(c.place)}</small></span><span class="saved-arrow">→</span></button>`).join(''); list.querySelectorAll('.saved-item').forEach(item => item.addEventListener('click', () => { state.chart = state.saved.find(c => c.id === item.dataset.id); renderChart(); document.querySelector('#calculator').scrollIntoView({behavior:'smooth'}); })); }
function formatText(text) { return escapeHtml(text).replace(/^### (.*)$/gm,'<h4>$1</h4>').replace(/^## (.*)$/gm,'<h3>$1</h3>').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>'); }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch])); }
function showToast(message) { const toast = document.createElement('div'); toast.className = 'toast'; toast.textContent = message; document.body.append(toast); setTimeout(() => toast.remove(), 2600); }
