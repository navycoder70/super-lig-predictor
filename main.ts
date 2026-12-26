import "zone.js";
import "@angular/compiler";
import { Component } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { init, use } from "echarts/core";
import { BarChart } from "echarts/charts";
import { TooltipComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
use([BarChart, TooltipComponent, GridComponent, CanvasRenderer]);
class League {
  completedWeeks = 0;
  remainingWeeks = 0;
  progress = 0;
  fixedCount = 0;
  target = 0;
  impact(c) {
    const a = c.slice(0, 7);
    const i = a.map(Math.abs).indexOf(Math.max(...a.map(Math.abs)));
    return (
      this.labels[i] + " (" + (a[i] > 0 ? "+" : "") + this.fmt(a[i], 2) + ")"
    );
  }
  changeRival(t) {
    this.rival = t;
    this.plot();
  }
  d: any;
  tab = 0;
  tabs = [
    "Tahminler",
    "Senaryo kur",
    "Puan durumu",
    "Takım analizi",
    "Arşiv",
    "Model raporu",
  ];
  base: any;
  res: any;
  busy = true;
  error = "";
  team = 0;
  rival = 1;
  penalty = 0;
  attack = 0;
  duration = 5;
  filter = -1;
  week = 0;
  games = [];
  table = [];
  sorted = [];
  scores = {};
  history = {};
  year = 2025;
  years = [];
  club = "";
  chart: any;
  worker: any;
  scenario = false;
  dirty = false;
  focus = 0;
  desc = "";
  colors = [
    "#aa1738",
    "#25282e",
    "#842343",
    "#167347",
    "#11623d",
    "#173569",
    "#325799",
    "#eb6b26",
    "#19793a",
    "#ba2631",
    "#ac1c27",
    "#137642",
    "#bf2135",
    "#3097c5",
    "#ed7827",
    "#d83237",
    "#c12136",
    "#685a89",
  ];
  codes = [
    "GS",
    "BJK",
    "TS",
    "AM",
    "KOC",
    "FB",
    "KAS",
    "BŞK",
    "RİZ",
    "GÖZ",
    "GB",
    "KON",
    "ÇOR",
    "ERZ",
    "ALA",
    "SAM",
    "GFK",
    "EYP",
  ];
  labels = [
    "Elo farkı",
    "Ev hücumu",
    "Ev savunması",
    "Ev formu",
    "Konuk hücumu",
    "Konuk savunması",
    "Konuk formu",
  ];
  fmt(n, k = 1) {
    return n.toLocaleString("tr-TR", {
      minimumFractionDigits: k,
      maximumFractionDigits: k,
    });
  }
  pct(v) {
    return v === 0 ? "%0" : v < 100 ? "<%0,1" : "%" + this.fmt(v / 1000, 2);
  }
  get picks() {
    return Object.keys(this.scores).length;
  }
  get shown() {
    return this.games.filter(
      (g) =>
        (this.filter < 0 || g.a === this.filter || g.b === this.filter) &&
        (!this.week || g.w === this.week),
    );
  }
  get hist() {
    return (this.history[this.year] || [])
      .filter((r) => !this.club || r.slice(1, 3).includes(this.club))
      .slice()
      .reverse();
  }
  get clubs() {
    return [
      ...new Set((this.history[this.year] || []).flatMap((r) => r.slice(1, 3))),
    ].sort();
  }
  get meetings() {
    return Object.values(this.history)
      .flat()
      .filter(
        (r: any) =>
          r.slice(1, 3).includes(this.d.names[this.team]) &&
          r.slice(1, 3).includes(this.d.names[this.rival]),
      )
      .reverse();
  }
  async ngOnInit() {
    try {
      this.d = await (await fetch("data.json")).json();
      const weeks = new Set(this.d.games.map(([week]) => week));
      const openWeeks = new Set(
        this.d.games.filter((g) => g[3] === undefined).map(([week]) => week),
      );
      this.remainingWeeks = openWeeks.size;
      this.completedWeeks = weeks.size - openWeeks.size;
      const played = this.d.games.filter((g) => g[3] !== undefined).length;
      this.progress = Math.round((100 * played) / this.d.games.length);
      this.table = this.d.names.map((name, i) => ({
        i,
        name,
        p: 0,
        w: 0,
        l: 0,
        d: 0,
        gf: 0,
        ga: 0,
        form: [],
      }));
      for (const [w, a, b, h, v] of this.d.games) {
        if (h === undefined) {
          const i = this.games.length,
            [x, y, c, e] = this.d.forecasts[i];
          this.games.push({ w, a, b, i, x, y, c, e, odds: this.odds(x, y) });
        } else {
          for (const [idx, f, t] of [
            [a, h, v],
            [b, v, h],
          ]) {
            const s = this.table[idx];
            s.gf += f;
            s.ga += t;
            s.p += f > t ? 3 : f === t ? 1 : 0;
            s[f > t ? "w" : f === t ? "d" : "l"]++;
            s.form.push(f > t ? "G" : f === t ? "B" : "M");
          }
        }
      }
      this.sorted = this.table
        .slice()
        .sort((a, b) => b.p - a.p || b.gf - b.ga - a.gf + a.ga);
      this.worker = new Worker("sim.js");
      this.worker.onerror = () => {
        this.error = "Simülasyon başlatılamadı. Lütfen sayfayı yenile.";
        this.busy = false;
      };
      this.worker.onmessage = ({ data }) => {
        if (!this.base) this.base = data;
        this.res = data;
        this.busy = false;
        this.go(0);
      };
      this.worker.postMessage({ d: this.d });
      this.history = await (await fetch("history.json")).json();
      this.years = Object.keys(this.history).reverse();
    } catch {
      this.error = "Maçlar yüklenemedi. Bağlantını kontrol et.";
    }
  }
  odds(x, y) {
    function prob(x) {
      let p = [Math.exp(-x)];
      for (let i = 1; i < 20; i++) p.push((p[i - 1] * x) / i);
      return p;
    }
    const a = prob(x),
      b = prob(y),
      o = [0, 0, 0];
    a.forEach((u, i) =>
      b.forEach((v, j) => (o[i > j ? 0 : i === j ? 1 : 2] += u * v)),
    );
    return o.map((z) => Math.round(z * 100));
  }
  go(t) {
    this.chart?.dispose();
    this.chart = null;
    this.tab = t;
    window.scrollTo(0, 0);
    if (t === 3) setTimeout(() => this.plot(), 0);
  }
  plot() {
    if (!document.querySelector("#chart")) return;
    this.chart ??= init(document.querySelector("#chart"));
    this.chart.setOption({
      grid: { left: 42, top: 20, right: 15, bottom: 32 },
      tooltip: { trigger: "axis", valueFormatter: (v) => "%" + v },
      xAxis: { type: "category", data: this.d.names.map((_, i) => i + 1) },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%" } },
      series: [this.team, this.rival].map((t, i) => ({
        type: "bar",
        name: this.d.names[t],
        data: this.res[t].rank.map((v) => +(v / 1000).toFixed(2)),
        color: i ? "#9060cc" : "#008566",
      })),
    });
  }
  choose(t) {
    this.team = t;
    if (t === this.rival) this.rival = (t + 1) % 18;
    this.plot();
  }
  get order() {
    return this.res
      .map((r, i) => ({ ...r, i }))
      .sort((a, b) => b.wins - a.wins || b.sum - a.sum);
  }
  edit(g, k, v) {
    if (v === "") {
      delete this.scores[g.i];
    } else {
      let pair = this.scores[g.i] || [0, 0];
      pair[k] = Number(v);
      this.scores[g.i] = pair;
    }
    this.dirty = true;
  }
  sweep() {
    for (const g of this.games)
      if (g.a === this.target || g.b === this.target)
        this.scores[g.i] = g.a === this.target ? [1, 0] : [0, 1];
    this.dirty = true;
    this.filter = this.target;
    this.week = 0;
  }
  run() {
    this.scenario = !!(this.picks || this.penalty || this.attack);
    if (!this.scenario) {
      this.clear();
      return;
    }
    this.busy = true;
    this.dirty = false;
    const until = (this.games[0]?.w || 1) + this.duration - 1;
    this.fixedCount = this.picks;
    this.desc =
      this.picks +
      " sabit skor" +
      (this.penalty || this.attack
        ? " · " +
          this.d.names[this.target] +
          " · " +
          this.penalty +
          " puan ceza · " +
          this.duration +
          " hafta %" +
          this.attack +
          " hücum değişimi"
        : "");
    this.worker.postMessage({
      d: this.d,
      options: {
        team: this.target,
        attack: this.attack,
        penalty: this.penalty,
        until,
        scores: this.scores,
      },
    });
  }
  clear() {
    this.scores = {};
    this.scenario = false;
    this.fixedCount = 0;
    this.dirty = false;
    this.res = this.base;
    this.attack = this.penalty = this.week = 0;
    this.filter = -1;
    this.go(0);
  }
}
Component({
  selector: "league-app",
  standalone: true,
  host: { "(window:resize)": "chart?.resize()" },
  template: `<header><div class="wrap flex"><div class="logo"><svg width="31" height="34" viewBox="0 0 32 34"><path fill="#c0fa59" d="M1 1H31V17Q30 27 16 33Q2 27 1 17Z"/><path fill="#102622" d="M16 4L19 11L27 12L21 17L23 25L16 21L9 25L11 17L5 12L13 11Z"/></svg>Şampiyon <em>AI</em></div><span>Süper Lig　/　2026–27</span></div></header>
@if(error){<p role="alert">{{error}}</p>}
@if(busy&&!error){<div class="loading" role="status">100.000 sezon simüle ediliyor…</div>}
@if(res&&!busy){
<nav><div class="wrap">@for(t of tabs;track t){<button [class.active]="tab===$index" (click)="go($index)">{{t}}</button>}</div></nav>
<main class="wrap">
@if(tab===0){
@let fav=order[0];
<section class="hero">
<div class="pitch"></div>
<div><small>{{scenario?'KRİTİK SENARYO':'ŞAMPİYONLUK FAVORİSİ'}}　 /　 {{d.date.split('-').reverse().join('.')}}</small><h1>{{d.names[fav.i]}}</h1>
<div class="big">{{pct(fav.wins)}}</div><p>Şampiyonluk olasılığı　 ·　 {{fmt(fav.sum/100000)}} beklenen puan</p>
<button class="lime" (click)="go(1)">{{scenario?'Senaryoyu değiştir':'Senaryonu oluştur'}}　↗</button></div>
<svg class="cup" viewBox="0 0 250 232" aria-hidden="true">
<defs><linearGradient id="gold"><stop stop-color="#caff75"/><stop offset=".44" stop-color="#f9ffd6"/><stop offset="1" stop-color="#80ca45"/></linearGradient></defs>
<g fill="none" stroke="url(#gold)" stroke-width="9"><path d="M78 44H34Q33 112 97 117M172 44H216Q217 112 153 117"/></g>
<path fill="url(#gold)" d="M65 26H185Q182 124 135 135L134 161Q134 174 163 177V188H87V177Q116 174 116 161L115 135Q68 124 65 26"/>
<path fill="#144b3e" d="M125 48L134 67L155 70L140 85L144 106L125 96L106 106L110 85L95 70L116 67Z"/>
<path stroke="#edffc9" stroke-width="9" stroke-linecap="round" d="M61 24H189M81 199H169"/>
</svg></section>
@if(scenario){<section class="flex note">{{desc}}<button (click)="clear()">Gerçek sonuçlara dön</button></section>}
<section class="panel season" aria-label="Sezon ilerlemesi">
  <div class="flex"><strong>2026–2027 Süper Lig Sezonu</strong><b class="up">Sezonun %{{progress}}’si tamamlandı</b></div>
  <div class="rail" aria-hidden="true"><div [style.width.%]="progress"></div></div>
  <div class="flex weeks"><span>{{completedWeeks}} hafta tamamlandı</span><span>{{remainingWeeks}} hafta kaldı</span></div>
  <details>
    <summary>Nasıl hesaplanıyor?</summary>
    <p>{{d.names.length}} takımın her biri {{completedWeeks+remainingWeeks}} maç oynuyor. Her maçta iki takım yer aldığı için ligde toplam {{d.games.length}} maç var.</p>
    <p>Şu ana kadar {{d.games.length-games.length}} maç oynandı, {{games.length}} maç kaldı. Yüzdeyi oynanan maç sayısını toplam maç sayısına bölerek hesaplıyoruz. Bir hafta ancak bütün maçları bitince tamamlanıyor.</p>
    @if(fixedCount){<p>Senaryonda {{fixedCount}} maçın skorunu sen belirledin. Bu skorlar gerçek sezonun ilerlemesini değiştirmez.</p>}
    @if(games.length>fixedCount){
      <p>Model, sonuçları belli olan maçları sabit tutar. Kalan {{games.length-fixedCount}} maç için 100.000 farklı sezon oynatır. Bu, toplam <b>{{fmt((games.length-fixedCount)*100000,0)}} maç simülasyonu</b> demek.</p>
    }@else{<p>Tüm skorlar belli olduğu için tahmin edilecek maç kalmadı.</p>}
    <p>{{d.names[fav.i]}}, 100.000 sezonun {{fmt(fav.wins,0)}} tanesinde şampiyon oldu. Yukarıdaki {{pct(fav.wins)}} oranı buradan geliyor.</p>
  </details>
</section>
<div class="flex heading"><h2>Şampiyonluk yarışı</h2></div>
<section class="panel scroll"><table><thead><tr><th>Takım</th><th>Puan</th><th>Sezon sonu</th><th>Şampiyonluk</th>@if(scenario){<th>İlk tahmin</th><th>Fark (puan)</th>}<th>İlk 4</th><th>Son 3</th></tr></thead><tbody>
@for(r of order;track r.i){<tr><td><button class="club" (click)="choose(r.i);go(3)"><i [style.background]="colors[r.i]">{{codes[r.i]}}</i>{{d.names[r.i]}}</button></td>
<td>{{table[r.i].p}}</td><td>{{fmt(r.sum/100000)}}</td><td><div class="chance"><div class="track"><div [style.width.%]="r.wins/1000"></div></div><b>{{pct(r.wins)}}</b></div></td>
@if(scenario){<td>{{pct(base[r.i].wins)}}</td><td [class.up]="r.wins>base[r.i].wins">{{r.wins>base[r.i].wins?'+':''}}{{fmt((r.wins-base[r.i].wins)/1000,2)}}</td>}<td>{{pct(r.top)}}</td><td>{{pct(r.drop)}}</td></tr>}
</tbody></table></section>
<p>Takıma dokunarak sıralama dağılımını incele. %0, simülasyonda gözlenmeyen sonucu gösterir. İlk 4 ve son 3 sıralama tahminidir. Puan sütunu oynanmış maçlara aittir.</p>
}
@if(tab===1){
<h1>Senaryo laboratuvarı</h1><p>Maç skorlarını sabitle veya bir takımın hücum gücünü değiştir. Diğer karşılaşmaları model oynatır.</p>
<section class="panel pad">
<div class="controls">
<label>Takım<select [value]="target" (change)="target=+$event.target.value">@for(n of d.names;track n){<option [value]="$index" [selected]="target===$index">{{n}}</option>}</select></label>
<label>Puan silme<select (change)="penalty=+$event.target.value">@for(n of [0,1,2,3,4,5,6,9,12,15];track n){<option [selected]="penalty===n">{{n}}</option>}</select></label>
<label>Hücum değişimi · %{{attack}}<input type="range" min="-50" max="50" step="5" [value]="attack" (input)="attack=+$event.target.value"></label>
<label>Süre · {{duration}} hafta<input type="range" min="1" max="18" [value]="duration" (input)="duration=+$event.target.value"></label></div>
<button class="alt" (click)="sweep()">{{d.names[target]}} kalan tüm maçlarını 1–0 kazansın</button>
</section>
<div class="flex sticky"><button class="go" (click)="run()">Hesapla · {{picks}} sabit skor →</button><button (click)="clear()">Sıfırla</button></div>
<div class="flex"><h2>Kalan fikstür</h2><select aria-label="Takım filtresi" (change)="filter=+$event.target.value"><option value="-1" [selected]="filter===-1">Tüm takımlar</option>@for(n of d.names;track n){<option [value]="$index" [selected]="filter===$index">{{n}}</option>}</select>
<select aria-label="Hafta" (change)="week=+$event.target.value"><option value="0" [selected]="week===0">Tüm haftalar</option>@for(g of games;track g.i){@if(g.i===0||games[g.i-1].w!==g.w){<option [value]="g.w" [selected]="week===g.w">{{g.w}}. hafta</option>}}</select></div>
<p>Boş skorlar otomatik simüle edilir. Tek tarafı seçersen diğer taraf 0 olur. Sabit skorlar hücum ayarından önceliklidir. Filtreler yalnızca listeyi değiştirir.</p>
<section class="panel">@for(g of shown;track g.i){<div class="match" [class.fixed]="scores[g.i]">
<span>H{{g.w}}</span><b>{{d.names[g.a]}}</b>
<div>@for(k of [0,1];track k){<select [attr.aria-label]="d.names[k?g.b:g.a]+' gol'" (change)="edit(g,k,$event.target.value)"><option value="" [selected]="!scores[g.i]">–</option>@for(num of [0,1,2,3,4,5,6,7,8,9,10];track num){<option [selected]="scores[g.i]?.[k]===num">{{num}}</option>}</select>}</div>
<b>{{d.names[g.b]}}</b><button (click)="edit(g,0,'')" aria-label="Skoru temizle">×</button>
<details><summary>Temel tahmin · 1 / X / 2　 %{{g.odds.join(' / %')}}</summary>
<p>Beklenen gol · {{fmt(g.x,2)}} – {{fmt(g.y,2)}}. En büyük model etkisi evde {{impact(g.c)}}, deplasmanda {{impact(g.e)}}. Yüzdeler yuvarlanır.</p></details></div>}
</section>}
@if(tab===2){<h1>Puan durumu</h1><p>Oynanan maçlar · {{d.date}} · Eşit puanda genel averaj gösterilir.</p><section class="panel scroll"><table><thead><tr><th>Takım</th><th>O</th><th>G</th><th>B</th><th>M</th><th>AG</th><th>YG</th><th>AV</th><th>P</th><th>Son 5</th></tr></thead><tbody>
@for(s of sorted;track s.i){<tr><td><button class="club" (click)="choose(s.i);go(3)"><i [style.background]="colors[s.i]">{{codes[s.i]}}</i>{{s.name}}</button></td><td>{{s.w+s.d+s.l}}</td><td>{{s.w}}</td><td>{{s.d}}</td><td>{{s.l}}</td><td>{{s.gf}}</td><td>{{s.ga}}</td><td>{{s.gf-s.ga}}</td><td><b>{{s.p}}</b></td><td>{{s.form.slice(-5).join(' ')}}</td></tr>}</tbody></table></section>}
@if(tab===3){
<h1>Takım karşılaştırması</h1>
<div class="controls">@for(k of [0,1];track k){<select [attr.aria-label]="k?'Rakip':'Takım'" (change)="k===0?choose(+$event.target.value):changeRival(+$event.target.value)">@for(n of d.names;track n){<option [selected]="(k?rival:team)===$index" [disabled]="k&&team===$index" [value]="$index">{{n}}</option>}</select>}</div>
<section class="panel pad"><h2>Sezon sonu sıralama olasılığı</h2>
<p><b class="up">{{d.names[team]}} · {{d.elo[team]}} Elo</b>　<b style="color:#7951ae">{{d.names[rival]}} · {{d.elo[rival]}} Elo</b>　 {{scenario?'Senaryo':'Temel tahmin'}}</p><div id="chart"></div></section>
<h2>İkili maç geçmişi</h2><section class="panel">@for(r of meetings;track $index){<p class="line">{{r[0]}} · {{r[1]}}　<b>{{r[3]}} – {{r[4]}}</b>　{{r[2]}}</p>}@empty{<p>Ortak maç yok.</p>}</section>}
@if(tab===4){<h1>Sonuç arşivi</h1><div class="controls"><select aria-label="Sezon" (change)="year=+$event.target.value;club=''">@for(y of years;track y){<option [selected]="+y===year" [value]="y">{{y}}–{{+y+1}}</option>}</select><select aria-label="Kulüp" (change)="club=$event.target.value"><option value="" [selected]="!club">Tüm takımlar</option>@for(n of clubs;track n){<option [selected]="club===n">{{n}}</option>}</select></div><section class="panel">@for(r of hist;track $index){<p class="line">{{r[0]}} · {{r[1]}}　<b>{{r[3]}} – {{r[4]}}</b>　{{r[2]}}</p>}</section>}
@if(tab===5){
<h1>Model raporu</h1>
<section class="panel pad"><h2>{{d.count}} maç · 2010–2026</h2>
<p>İki LightGBM modeli, ev ve deplasman gollerini ayrı ayrı tahmin eder. Elo farkı, son maçlara daha yüksek ağırlık veren gol ve puan ortalamaları kullanılır. Poisson dağılımından 100.000 sezon örneklenir. Her senaryo aynı rastgele sayı dizisini kullanır.</p>
<p>Gelecek maçlarda güç değerleri sabit kalır. Kadro, transfer veya sakatlıklar otomatik izlenmez. Hücum sürgüsü beklenen golü seçilen süre boyunca değiştirir. Fikstürdeki açıklamalar temel modelin en büyük mutlak TreeSHAP katkısını log gol ölçeğinde gösterir.</p>
<h2>Geçmiş sezon testi</h2><p>Her sezonun modeli önceki sezonlarla eğitildi. Form ve Elo her maçtan sonra güncellendi. Doğruluk 1/X/2 maç sonucunu ölçer. Log kaybında düşük değer daha iyidir. Referans, eğitim dönemindeki genel sonuç sıklıklarıdır.</p>
<div class="scroll"><table><thead><tr><th>Sezon</th><th>Maç</th><th>Doğruluk</th><th>Log kaybı</th><th>Referans</th></tr></thead><tbody>@for(r of d.tests;track r[0]){<tr><td>{{r[0]}}–{{r[0]+1}}</td><td>{{r[1]}}</td><td>%{{fmt(r[2])}}</td><td>{{fmt(r[3],4)}}</td><td>{{fmt(r[4],4)}}</td></tr>}</tbody></table></div>
<p>Arşiv, kaynağın sağladığı lig maçlarını kapsar. 2011–12 play-off maçları ve kaynakta bulunmayan hükmen sonuçlar dahil değildir. Simülasyonda eşit puanda önce eşit takımların kendi aralarındaki puan, averaj ve gol, sonra genel averaj ve gol kullanılır. Tam eşitlikte sıra dönüşümlü belirlenir. Bu bir olasılık tahminidir.</p></section>}
<footer>Veri tarihi · {{d.date}}　<a href="https://www.tff.org/?pageID=198">TFF fikstürü</a>　<a href="https://www.football-data.co.uk/turkeym.php">Football-Data</a>　<a href="https://github.com/navycoder70/super-lig-predictor">GitHub ↗</a>　<a href="https://navycoder70.github.io/tr/">Mehmet Özlü</a></footer></main>}`,
})(League);
bootstrapApplication(League);
