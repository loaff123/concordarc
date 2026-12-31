# ConcordArc

[Open ConcordArc · 在线体验](https://loaff123.github.io/concordarc/)

At 3,278 Ma, zircon spot CNP13F 30.1 fits a 95% Wetherill ellipse if the error correlation is between about 0.142 and 0.807. Test just 0 and 0.95 and you would reject that age twice.

ConcordArc traces where a closed-system U–Pb curve meets the measurement ellipse as correlation varies. It is for students and geoscientists reading tables that give two ratio errors without a separate correlation column. You can test a range of assumptions before deciding whether to seek the original reduction data.

## One-minute example

Run `node cli.mjs --record 3278 < example.json` with Node 24. No packages or network are needed. [The input](example.json) uses two ratios and their absolute 1σ uncertainties from [Masquelin et al. (2021), Table I](https://doi.org/10.1016/j.dib.2021.107179). The correlation range 0–0.95 and selected value 0.5 are illustrative assumptions.

| Question | Report field | Compatible ages in Ma |
|---|---|---|
| Does at least one correlation work? | possible | 3223.508–3283.191 |
| Does the selected 0.5 work? | fixed | 3234.320–3282.275 |
| Does every correlation in the range work? | guaranteed | None |

An empty last row means no single age fits every ellipse. It does **not** rule out a fit at the actual correlation. These are geometric compatibility sets. They are neither a fitted geological date nor a probability distribution over ages.

## Explore

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and open http://127.0.0.1:8000/. Calculations stay in your browser.

- In the opening example move the correlation slider from 0.5 to either end. Watch the selected age band move past the red probe. Select a band endpoint to inspect the permitted correlation there.
- Choose **Two arcs** to see a single ellipse admit two separated ranges. **Between grid points** shows how a whole-Ma scan misses an interval. Both examples are synthetic.
- Edit the spot, bounds or joint probability. You can tab to the sliders and use arrow keys, or enter values directly. Export JSON to save the full intervals and probe. Reset restores the selected example.

## Inputs and replay

Use radiogenic ratios in Wetherill order, dimensionless absolute standard errors, and ages in millions of years. Convert percentages to absolute errors and divide quoted 2σ errors by two first.

| Key | Meaning | Limits |
|---|---|---|
| x, sx | ²⁰⁷Pb* / ²³⁵U and its 1σ | 0–100 and 1e−7–10 |
| y, sy | ²⁰⁶Pb* / ²³⁸U and its 1σ | 0–2 and 1e−8–1 |
| low, rho, high | Lower, selected and upper error correlation | −0.999 ≤ low ≤ rho ≤ high ≤ 0.999 |
| level | Joint ellipse probability in percent | 90, 95 or 99 |

```sh
node cli.mjs example.json
node cli.mjs --probe 3278 < example.json
node cli.mjs --record 3278 < example.json > report.json
node cli.mjs --verify report.json
sh tests/run.sh
```

The CLI accepts UTF-8 JSON up to 2 MiB. The input object must have exactly those eight numeric fields. With no arguments it reads piped data or runs the example for an interactive terminal or empty stdin. Verification recomputes the report and prints `Verified` on success. It tests numerical consistency, not the origin of the data. For multi-spot work, pipe an array of objects with `input` and `times` (probe ages) into `node cli.mjs --batch`. Each spot is treated separately.

The age search is clipped to 0–4600 Ma. The model assumes Gaussian analytical error, fixed decay constants and a closed system. It does not correct for common lead, lead loss, initial disequilibrium or systematic uncertainty. Prefer measured covariance when available. See [methods, numerical limits and benchmarks](REPORT.md). Code and original interface under [MIT](LICENSE). The three measured examples use individual numerical facts credited in the report.

## 中文

在 3,278 Ma，锆石测点 CNP13F 30.1 与 95% 联合误差椭圆相容的相关系数约为 0.142 至 0.807。只检查假设范围的两端 0 和 0.95，会两次排除这个年龄。

ConcordArc 用于检查锆石铀铅定年表中的测量误差相关性。输入两个放射成因比值和各自的绝对标准误差，即可比较三种条件下的相容年龄区间。默认例子的比值和误差取自 [Masquelin 等（2021）表 I](https://doi.org/10.1016/j.dib.2021.107179)，相关系数范围和选定值均为演示假设。

- 至少一个相关系数相容时，年龄范围为 3223.508–3283.191 Ma。固定 ρ 为 0.5 时，范围为 3234.320–3282.275 Ma。没有一个年龄能同时满足范围内的所有 ρ。
- 使用 Node 24 运行 `node cli.mjs --record 3278 < example.json` 即可离线复现。用 `node cli.mjs --verify report.json` 复核导出的报告。核心测试命令为 `sh tests/run.sh`。
- 运行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 http://127.0.0.1:8000/ 并切换简体中文。移动滑块、点选端点或直接输入年龄，查看允许的相关系数。另有双段交集和窄区间两个合成反例。
- x、y 依次为 ²⁰⁷Pb* / ²³⁵U、²⁰⁶Pb* / ²³⁸U。sx、sy 必须是绝对 1σ。百分比须先换算，2σ 数值须先除以二。已有可靠协方差时，应优先使用。
- 计算限于 0–4600 Ma，假设封闭体系、正态分析误差和固定衰变常数。不校正普通铅、铅丢失、初始不平衡或系统误差。区间表示测量相容性，不能直接认定地质年龄。[技术报告](REPORT.md) · [许可](LICENSE)
