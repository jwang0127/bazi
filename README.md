# 玄衡八字 · Xuanheng BaZi

中文响应式八字在线排盘与分析工具，支持阳历、农历、节气四柱、五行结构、大运、本地保存和 DeepSeek 辅助解读。

## 开发

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
```

## 说明

- `lunar-javascript` 负责阳历/农历换算、节气边界、四柱与大运计算。
- 命盘保存在浏览器 `localStorage`，最多保存 12 条。
- DeepSeek API Key 通过页面设置输入，仅保存在当前浏览器本地，不写入代码或仓库。
- 命理分析仅供传统文化学习与娱乐参考，不构成医疗、法律、财务或其他重大决策依据。
