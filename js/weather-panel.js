/* Weather estimates are local to the selected grid point. They do not publish warnings. */
(function(root) {
  'use strict';
  const core=root.NDWeatherModel;
  const fusion=root.NDWeatherFusion, storms=root.NDWeatherStorms;
  const words={
    original:'Original model|原模型|Modelo original|Modèle initial|Modello originale|元のモデル',
    blend:'Combined|融合模型|Combinado|Combiné|Combinato|統合モデル',
    compare:'Compare models|对比模型|Comparar modelos|Comparer les modèles|Confronta i modelli|モデルを比較',
    extra:'Add forecast models|加载更多预报模式|Añadir modelos|Ajouter des modèles|Aggiungi modelli|予報モデルを追加',
    candidates:'Matched test days|同日对比检验|Días coincidentes|Jours comparés|Giorni confrontati|同日の検証',
    originalStudy:'Original model results|原模型检验结果|Resultados del modelo original|Résultats du modèle initial|Risultati del modello originale|元のモデルの評価',
    held:'Original retained. Evidence for the blend was insufficient.|保留原模型。融合效果的证据不足。|Se mantiene el original por falta de evidencia.|Le modèle initial est conservé, faute de résultats probants.|È mantenuto il modello originale per mancanza di prove.|改善の根拠が不十分なため、元のモデルを使用します。',
    unavailable:'Incomplete inputs. Using the original model where available.|输入不全。有数据时使用原模型。|Datos incompletos. Se usa el modelo original si está disponible.|Données incomplètes. Modèle initial utilisé si disponible.|Dati incompleti. Se possibile si usa il modello originale.|入力不足のため、利用できる場合は元のモデルを使用します。',
    difference:'Brier error reduction|布里尔误差降幅|Reducción del error de Brier|Réduction de l’erreur de Brier|Riduzione dell’errore di Brier|ブライア誤差の減少率',
    untestedSites:'Six locations excluded from training|未参与训练的 6 个地点|Seis lugares sin entrenamiento|Six sites hors entraînement|Sei luoghi esclusi dall’addestramento|学習に含めなかった6地点',
    checks:'Same days and locations · lower Brier scores are better.|相同日期与地点，布里尔分数越低越好。|Mismos días y lugares. Un Brier menor es mejor.|Mêmes dates et lieux. Un score de Brier bas est préférable.|Stessi giorni e luoghi. Un Brier più basso è migliore.|同じ日と地点で比較。ブライアスコアは低いほど良好です。',
    matched:'Available paired forecasts|有可比预报的样本|Pronósticos emparejados|Prévisions appariées|Previsioni abbinate|比較可能な予測',
    mixNote:'The blend learns how much weight to give each forecast. μ means ensemble mean.|融合模型通过历史检验学习各模式权重。μ 为集合平均。|La combinación aprende los pesos. μ indica la media del conjunto.|La combinaison apprend les poids. μ indique la moyenne d’ensemble.|La combinazione apprende i pesi. μ indica la media di insieme.|各予報の重みを学習します。μ はアンサンブル平均です。',
    modelInput:'Forecast inputs|预报输入|Datos de entrada|Prévisions en entrée|Previsioni in ingresso|入力予報',
    references:'Other forecasts · comparison only|其他预报 · 仅供对比|Otras previsiones · solo comparación|Autres prévisions · comparaison seule|Altre previsioni · solo confronto|その他の予報・比較のみ',
    moreModels:'Check other forecasts|查看其他预报|Consultar otras previsiones|Voir les autres prévisions|Vedi altre previsioni|他の予報を確認',
    heatCheck:'At 20 airports, the blend estimated 8.3% on average. Highs reached 35 °C on 11.7% of matched days.|在 20 座机场，融合模型平均估算为 8.3%，实际有 11.7% 的匹配日达到 35 °C。|En 20 aeropuertos se estimó un 8,3 % de media. Se alcanzaron 35 °C el 11,7 % de los días comparados.|Dans 20 aéroports, la moyenne prévue était de 8,3 %. 35 °C ont été atteints 11,7 % des jours comparés.|In 20 aeroporti la media stimata era dell’8,3%. Nell’11,7% dei giorni confrontati si sono raggiunti 35 °C.|20空港での平均推定値は8.3%でした。比較日の11.7%で35 °C以上を観測しました。',
    historicalOnly:'Historical comparison only|仅用于历史对比|Solo comparación histórica|Comparaison historique uniquement|Solo confronto storico|過去の比較のみ',
    blendHistory:'Combined estimates appear only on matched test days.|融合估算仅显示有配对数据的检验日。|Solo se muestran combinaciones en días de prueba coincidentes.|La combinaison apparaît uniquement les jours de test appariés.|Stime combinate solo per giorni di test abbinati.|統合推定は同日に比較できた検証日のみ表示します。',
    independent:'Separate forecast periods|独立的预报时段|Períodos de previsión distintos|Périodes de prévision distinctes|Periodi di previsione separati|別の予報期間',
    init:'Model run|起报时间|Inicio del modelo|Initialisation|Inizializzazione|初期時刻',
    storm:'Check storm at this point|查看此处风暴|Consultar tormenta en este punto|Voir l’orage à ce point|Controlla temporali sul punto|この地点の雷雨を確認',
    stormNote:'Contiguous U.S. · Next 60 min for a tracked storm covering the point. Each probability applies to the whole storm.|美国本土连续区域。未来 60 分钟内覆盖此点的风暴发生强天气的概率，并非该点的概率。|EE. UU. contiguos · Próximos 60 min para la tormenta que cubre el punto. Cada probabilidad se refiere a toda la tormenta.|États-Unis contigus · 60 min pour l’orage couvrant le point. Chaque probabilité concerne l’orage entier.|Stati Uniti contigui · 60 min per il temporale che copre il punto. Ogni probabilità riguarda l’intero temporale.|米国本土でこの地点を覆う雷雨の今後60分の確率です。地点自体の確率ではありません。',
    absent:'No tracked storm covers this point. Local risk is unknown.|没有追踪中的风暴覆盖此处。当地风险未知。|Ninguna tormenta rastreada cubre el punto. Riesgo local desconocido.|Aucun orage suivi sur ce point. Risque local inconnu.|Nessun temporale monitorato copre il punto. Rischio locale sconosciuto.|追跡中の雷雨はこの地点にありません。現地のリスクは不明です。',
    staleStorm:'Storm data unavailable or expired.|风暴数据不可用或已过期。|Datos de tormentas no disponibles o caducados.|Données orageuses indisponibles ou périmées.|Dati temporali non disponibili o scaduti.|雷雨データが取得できないか期限切れです。',
    anyStorm:'Any severe hazard|任一强天气|Cualquier peligro grave|Tout phénomène violent|Qualsiasi fenomeno grave|いずれかの激しい現象',
    hail:'Hail|冰雹|Granizo|Grêle|Grandine|ひょう',
    tornado:'Tornado|龙卷风|Tornado|Tornade|Tornado|竜巻',
    stations:'At 12 German stations, estimates ran high on average.|在德国 12 个气象站，模型的平均估算偏高。|La probabilidad media estimada fue alta frente a lo observado en 12 estaciones alemanas.|Les estimations moyennes étaient trop élevées sur 12 stations allemandes.|Le stime medie erano troppo alte in 12 stazioni tedesche.|ドイツ12観測所の検証では、平均予測値が観測頻度を上回りました。',
    localExtremes:'A grid average can miss heavy precipitation or strong gusts at your exact location. Check local warnings.|网格数据可能无法反映您所在地的强降水或强阵风，请查看当地预警。|La media de una celda puede ocultar precipitaciones intensas o rachas fuertes en tu zona. Consulta los avisos locales.|La moyenne d’une maille peut masquer de fortes précipitations ou des rafales locales. Consultez les alertes locales.|La media di una cella può nascondere precipitazioni intense o forti raffiche nella tua zona. Consulta gli avvisi locali.|格子の平均値では局地的な大雨や強い突風を捉えきれない場合があります。地域の警報を確認してください。',
    polar:'The experimental model covers 60°S to 60°N. Check local weather forecasts and official alerts for this point.|实验模型仅覆盖南纬 60° 至北纬 60°。请查看当地天气预报和官方预警。|El modelo experimental cubre de 60° S a 60° N. Consulta las previsiones locales y los avisos oficiales.|Le modèle expérimental couvre de 60° S à 60° N. Consultez les prévisions locales et les alertes officielles.|Il modello sperimentale copre da 60° S a 60° N. Consulta le previsioni locali e gli avvisi ufficiali.|この試験モデルは南緯60度から北緯60度までが対象です。現地の天気予報と公式の警報をご確認ください。',
    input:'GFS input|GFS 输入|Dato GFS|Prévision GFS|Dato GFS|GFS 入力',
    interval:'95% interval for the reduction|误差降低幅度的 95% 区间|Intervalo del 95% para la reducción|Intervalle à 95 % de la réduction|Intervallo al 95% della riduzione|誤差の減少率の95%区間',
    overall:'All test locations|全部测试地点|Todos los lugares evaluados|Tous les sites testés|Tutti i siti esaminati|全検証地点',
    title:'24-hour weather risks|未来 24 小时天气风险|Riesgos en 24 h|Risques météo sur 24 h|Rischi meteo nelle 24 ore|24時間の気象リスク',
    research:'Experimental|试验版|Experimental|Expérimental|Sperimentale|試験版',
    context:'Chance of crossing each threshold at this grid point. Official warnings are separate.|网格点达到各阈值的概率。官方预警单独显示。|Probabilidad de alcanzar cada umbral en este punto. Los avisos oficiales se muestran aparte.|Probabilité de franchir chaque seuil en ce point. Les alertes officielles sont présentées séparément.|Probabilità di raggiungere ogni soglia in questo punto. Le allerte ufficiali sono separate.|この格子点で各基準に達する確率です。公式の警報とは別に表示しています。',
    prompt:'Choose a place to see the chance of heavy precipitation, strong gusts, heat or cold.|选择地点，查看强降水、强阵风及高低温的概率。|Elige un lugar para ver la probabilidad de precipitación intensa, rachas, calor o frío.|Choisissez un lieu pour voir les probabilités de fortes précipitations, de rafales, de chaleur ou de froid.|Scegli un luogo per vedere le probabilità di precipitazioni intense, raffiche, caldo e freddo.|場所を選ぶと大雨や強い突風、高温、低温の確率が表示されます。',
    calculate:'Calculate risks|计算风险|Calcular riesgos|Calculer les risques|Calcola i rischi|リスクを計算',
    precip:'Precipitation|降水量|Precipitación|Précipitations|Precipitazioni|降水量',
    gust:'Wind gust|阵风|Racha|Rafale|Raffica|突風',
    heat:'High temperature|高温|Calor|Chaleur|Caldo|高温',
    cold:'Low temperature|低温|Frío|Froid|Freddo|低温',
    method:'How reliable are these estimates?|估算结果有多可靠？|¿Qué fiabilidad tienen las estimaciones?|Quelle est la fiabilité de ces estimations ?|Quanto sono affidabili le stime?|推定値の信頼性について',
    test:'Historical test · 26 reference points|历史检验 · 26 个参考点|Prueba histórica · 26 puntos|Test historique · 26 points|Test storico · 26 punti|過去の検証・26地点',
    history:'Check past days|逐日回测|Consultar días anteriores|Vérifier les jours passés|Controlla i giorni passati|日別の検証結果',
    historyNote:'Reconstructed at 00:00 UTC from archived forecasts. A check marks days when ERA5 reached the threshold.|用历史预报重建每日 00:00 UTC 的估算。勾号表示 ERA5 达到阈值。|Reconstrucción a las 00:00 UTC con previsiones archivadas. Una marca indica que ERA5 alcanzó el umbral.|Reconstitution à 00:00 UTC à partir des prévisions archivées. Une coche indique que le seuil a été atteint selon ERA5.|Ricostruzione alle 00:00 UTC da previsioni archiviate. Il segno di spunta indica che ERA5 ha raggiunto la soglia.|過去の予報から毎日00:00 UTC 時点を再現。チェックは ERA5 が基準に達した日です。',
    met:'Threshold reached|达到阈值|Umbral alcanzado|Seuil atteint|Soglia raggiunta|基準到達',
    month:'Test month|回测月份|Mes de prueba|Mois du test|Mese di verifica|検証月',
    skill:'Reduction in probability error vs. seasonal history|与同期历史频率相比，概率误差降低|Reducción del error frente a la frecuencia estacional|Réduction de l’erreur par rapport à la fréquence saisonnière|Riduzione dell’errore rispetto alla frequenza stagionale|季節別の過去の頻度と比べた確率誤差の減少',
    sample:'location-days|个地点日|días por ubicación en total|jours-lieux|giorni-località|地点日',
    events:'threshold crossings|次达到阈值|casos|seuils atteints|superamenti|基準到達日',
    skillNote:'The Brier score measures squared probability error. Lower is better. Results vary by place and season.|布里尔分数衡量概率误差的平方均值，越低越好。效果随地点和季节变化。|El índice de Brier mide el error cuadrático de las probabilidades. Menos es mejor. Varía por lugar y estación.|Le score de Brier mesure l’erreur quadratique des probabilités. Plus il est bas, mieux c’est. Il varie selon le lieu et la saison.|Il punteggio di Brier misura l’errore quadratico delle probabilità. Più è basso, meglio è. Varia per località e stagione.|ブライアスコアは確率の平均二乗誤差で、低いほど良い値です。場所や季節によって変動します。',
    seasonal:'Seasonal history|同期历史|Frecuencia estacional|Historique saisonnier|Frequenza stagionale|季節別の過去の頻度',
    single:'One-variable model|单变量模型|Una variable|Une variable|Una variabile|単変量モデル',
    local:'At this point|此参考点|En este punto|À ce point|In questo punto|この地点',
    few:'Few local events. Interpret with care.|本地样本事件较少，请谨慎解读。|Pocos casos locales. Interpreta con cautela.|Peu de cas locaux. Prudence.|Pochi eventi locali. Interpretare con cautela.|この地点の事例は少ないため注意が必要です。',
    weaker:'Seasonal history performed better here.|此处同期历史表现更好。|La frecuencia estacional fue mejor aquí.|Ici, la fréquence saisonnière était plus précise.|Qui la frequenza stagionale è stata più precisa.|この地点では季節別の過去の頻度の方が良好でした。',
    model:'Model|模型|Modelo|Modèle|Modello|モデル',
    raw:'GFS threshold|GFS 阈值判定|Umbral GFS|Seuil GFS|Soglia GFS|GFS 基準判定',
    separate:'The hourly outlook uses a different model mix.|逐小时预报采用不同的模式组合。|La previsión horaria combina otros modelos.|La prévision horaire combine d’autres modèles.|La previsione oraria combina altri modelli.|時間別予報では別のモデルを組み合わせています。',
    detail:'GFS forecast runs supply 17 inputs. Regression and boosted trees were tested against ERA5 grid estimates. Total precipitation includes snow as water equivalent. The hourly forecast uses a separate model mix.|采用 GFS 预报的 17 项特征，以 ERA5 网格估算检验回归和提升树模型。总降水量包含降雪的液态水当量。逐小时预报另用多模式数据。|Se probaron regresión y árboles potenciados con 17 variables de GFS y datos de rejilla ERA5. La precipitación incluye nieve equivalente en agua. La previsión horaria usa otros modelos.|Régression et arbres renforcés ont été testés avec 17 variables GFS et les estimations ERA5. Les précipitations incluent la neige en équivalent eau. La prévision horaire combine d’autres modèles.|Regressione e alberi potenziati sono stati testati su 17 variabili GFS e stime ERA5. Le precipitazioni includono la neve in equivalente d’acqua. La previsione oraria combina altri modelli.|GFS の17変数を使う回帰と勾配ブースティング木を ERA5 格子データで検証しました。降水量は雪の水当量を含みます。時間別の予報は別のモデルの組み合わせです。',
    caveat:'A separate check at 20 airports found more high-temperature days than the model expected. Local extremes can be missed.|在 20 个机场的独立检验中，实测高温日比模型预期更多。局地极端天气可能漏报。|En 20 aeropuertos se observaron más días de calor de lo previsto. Los extremos locales pueden pasar inadvertidos.|Dans 20 aéroports, les journées chaudes étaient plus fréquentes que prévu. Des extrêmes locaux peuvent échapper au modèle.|In 20 aeroporti i giorni di caldo sono stati più del previsto. Il modello può non cogliere gli estremi locali.|20空港での検証では高温の日数がモデルの予想を上回りました。局地的な極端現象を見逃す場合があります。',
    transfer:'This point was outside the 26-site evaluation.|此地点不在 26 个检验点内。|Este punto no figura entre los 26 evaluados.|Ce point ne fait pas partie des 26 sites testés.|Punto non incluso nei 26 siti valutati.|この地点は検証対象の26地点に含まれません。',
    scarce:'Limited examples at this probability|该概率区间样本较少|Pocos casos en este rango|Peu de cas dans cet intervalle|Pochi casi in questa fascia|この確率帯の事例はわずかです',
    withheld:'— Estimate unavailable or outside the tested range. Check the source forecast.|— 无可用估算或超出检验范围，请查看来源预报。|— Estimación no disponible o fuera del rango. Consulta la previsión original.|— Estimation indisponible ou hors plage. Consultez la prévision d’origine.|— Stima non disponibile o fuori intervallo. Consulta la previsione originale.|— 推定値がないか検証範囲外です。元の予報をご確認ください。',
    bin:'In this probability range|当前概率区间|En este rango|Dans cet intervalle|In questa fascia|この確率帯',
    observed:'ERA5 event frequency|ERA5 中的发生率|Frecuencia en ERA5|Fréquence dans ERA5|Frequenza in ERA5|ERA5 の発生頻度',
    average:'Average forecast|平均预报概率|Previsión media|Prévision moyenne|Previsione media|平均予測確率',
    updated:'Inputs retrieved|预报获取时间|Datos obtenidos|Données reçues|Dati acquisiti|データ取得',
    hint:'Select a condition for test results|选择天气条件查看检验结果|Elige una condición para ver los resultados|Choisissez un phénomène pour voir les résultats|Seleziona una condizione per i risultati|項目を選択して検証結果を表示',
    grid:'Grid point|网格点|Punto de rejilla|Point de grille|Punto griglia|格子点'
  };
  const levels=['≥ 25 mm','≥ 60 km/h','≥ 35 °C','≤ −10 °C'];
  const units=['mm','km/h','°C','°C'];
  const icons=['rain','wind','heat','snow'];
  const source=(href,name)=>'<a target="_blank" rel="noopener noreferrer" href="'+href+'">'+name+
    ' <svg aria-hidden="true" width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 12 12 2 M3 2h9v9"/></svg></a>';
  const credit=source('https://open-meteo.com/en/docs/previous-runs-api','GFS · Open-Meteo');
  const when=v=>new Date(v).toISOString().slice(0,16).replace('T',' ');
  const percent=v=>v==null?'—':v<.01?'&lt;1%':v>.99?'&gt;99%':Math.round(v*100)+'%';
  const match=(report,p)=>report?.bins?.find(row=>row[0]===Math.min(9,Math.floor(p*10)));
  function panel(node,l,{t,esc,json,cached,peek}) {
    const lang=['en','zh','es','fr','it','ja'].indexOf(l);
    const tr=key=>words[key].split('|')[Math.max(0,lang)];
    const num=n=>n.toLocaleString(l);
    let signature, session, controller;
    const heading=p=>'<div class="wx-heading"><h4>'+tr('title')+(p?' · '+esc(p.name):'')+'</h4><span>'+tr('research')+'</span></div>';
    function history(details,bundle,point,mix) {
      if(!details) return ()=>{};
      const target=details.querySelector('div');
      let month,selected,serial=0;
      const display=async k=>{
        selected=k;
        if(!details.open) return;
        const revision=++serial;
        target.textContent=t('waiting');
        try {
          const hasBlend=mix?.results[k]?.released;
          const [data,paired]=await Promise.all([
            cached('weather-history-'+bundle.weightsDigest,()=>json('public-data/weather-history.json')),
            hasBlend?cached('paired-'+mix.sourceDigest,()=>json('public-data/weather-fusion-replay.json')).catch(()=>null):null
          ]);
          if(!details.isConnected || !details.open || revision!==serial) return;
          const rows=core.replay(data,bundle,point,k);
          const months=[...new Set(rows.map(r=>when(r.time).slice(0,7)))].reverse();
          if(!months.includes(month)) month=months[0];
          const index=core.keys.indexOf(k);
          const label=tr(k)+' '+levels[index];
          const unit=units[index];
          const extra=paired?.points?.[point.id];
          const compare=hasBlend && paired?.model===fusion.model && paired.sourceDigest===mix.sourceDigest &&
            paired.baseDigest===bundle.weightsDigest && extra?.lat===point.lat && extra?.lon===point.lon;
          const pairedValue=r=>{
            const day=(r.time-data.start)/(24*core.hour);
            const v=extra?.days?.[day]?.[index];
            return Number.isInteger(v) && v>=0 && v<=10000 && r.probability!==null?percent(v/10000):'—';
          };
          target.innerHTML='<div class="wx-heading"><b>'+esc(point.name)+' · '+label+'</b><select aria-label="'+tr('month')+'">'+
            months.map(m=>'<option'+(m===month?' selected':'')+'>'+m+'</option>').join('')+'</select></div>'+
            '<p>'+tr('historyNote')+(compare?' '+tr('blendHistory'):'')+'</p><div class="wx-history-table" role="region" tabindex="0" aria-label="'+label+'"></div>';
          const table=target.querySelector('.wx-history-table');
          const draw=()=>{
            table.innerHTML='<table><thead><tr><th>UTC</th><th>'+tr('original')+'</th>'+(compare?'<th>'+tr('blend')+'</th>':'')+
              '<th>GFS ('+unit+')</th><th>ERA5 ('+unit+')</th></tr></thead><tbody>'+
              rows.filter(r=>when(r.time).startsWith(month)).reverse().map(r=>'<tr><th scope="row">'+(root.NDPredictions?.traceLink?.(l,point,k,when(r.time).slice(0,10))||when(r.time).slice(5,10))+'</th><td>'+
                percent(r.probability)+'</td>'+(compare?'<td class="wx-paired-value">'+pairedValue(r)+'</td>':'')+
                '<td>'+r.gfs.toFixed(1)+'</td><td>'+r.era.toFixed(1)+
                (r.event?' <span role="img" aria-label="'+tr('met')+'">✓</span>':'')+'</td></tr>').join('')+'</tbody></table>';
            table.scrollTop=0;
          };
          target.querySelector('select').onchange=e=>{month=e.target.value;draw();};
          draw();
        } catch {if(revision===serial) target.textContent=t('fail');}
      };
      details.ontoggle=()=>display(selected);
      return display;
    }
    const frac=v=>Number.isFinite(v)?(v*100).toFixed(1)+'%':'—';
    function comparison(k,state) {
      const {mix,extra,used}=state;
      const r=mix?.results[k],i=core.keys.indexOf(k);
      if(!r || !fusion.paired(r) || !fusion.paired(r.unseen) || !Array.isArray(r.ci)) return '';
      const other=mix.historical?.[k];
      const period=(i===3?'2026-01-23 – 02-10 · ':'')+'2026-08-01 – 11-29 UTC';
      const bar=(label,v)=>'<span>'+label+'</span><i aria-hidden="true"><i style="width:'+(100*v/Math.max(r.before,r.after))+'%"></i></i><b>'+v.toFixed(4)+'</b>';
      const predictions=r.group.map(key=>{
        const v=extra?.values?.[key]?.[i];
        return '<div><span>'+fusion.labels[key]+'</span><b>'+(Number.isFinite(v)?v.toFixed(1)+' '+units[i]:'—')+'</b></div>';
      }).join('');
      return '<div class="wx-comparison"><div class="wx-heading"><b>'+tr('compare')+'</b><span>'+
        tr(used[k]?'blend':'original')+'</span></div>'+
        (!r.released?'<p>'+tr('held')+'</p>':!used[k]?'<p>'+tr('unavailable')+'</p>':'')+
        '<div class="wx-performance"><div><b>'+tr('candidates')+'</b><br><small>'+period+'</small>'+
        '<p>'+tr('matched')+' · '+num(r.n)+' / '+num(r.eligible)+' · '+num(r.events)+' '+tr('events')+'</p>'+
        '<div class="wx-bars">'+bar(tr('original'),r.before)+bar(tr('blend'),r.after)+'</div>'+
        '<small>'+tr('checks')+'</small><p>'+tr('difference')+' · <b>'+frac(r.skill)+'</b><br>'+
        tr('interval')+' · '+r.ci.map(frac).join(' – ')+'<br>'+tr('untestedSites')+' · '+frac(r.unseen.skill)+'</p></div>'+
        '<div><b>'+tr('modelInput')+'</b><div class="wx-members">'+predictions+'</div>'+
        '<p>'+tr('mixNote')+'</p>'+
        (fusion.paired(other)?'<small>+ '+source('https://developers.google.com/weathernext/guides/faq','Google WeatherNext 2')+
          ' · '+tr('historicalOnly')+' · '+tr('difference')+' '+frac(other.skill)+' ('+num(other.n)+')</small>':'')+
        '</div></div>'+(k==='heat'?'<p>'+tr('heatCheck')+'</p>':'')+
        (state.input?'<div class="wx-guidance"></div>':'')+'</div>';
    }
    function guidance(target,k,p,state) {
      if(!target || !state.input) return;
      const i=core.keys.indexOf(k),start=state.input.start;
      const title='<b>'+tr('references')+'</b>';
      const draw=()=>{
        if(!target.isConnected) return;
        const job=state.reference;
        if(job?.start===start) {
          target.innerHTML=title+'<div class="wx-members">'+fusion.refGroups[i].map(key=>{
            const x=job.values[key][i];
            return '<div><span>'+fusion.referenceNames[key]+'</span><b>'+(Number.isFinite(x)?x.toFixed(1)+' '+units[i]:'—')+'</b></div>';
          }).join('')+'</div><small>'+source('https://open-meteo.com/en/docs/previous-runs-api','Open-Meteo')+
            ' · '+tr('updated')+' '+when(job.at)+' UTC</small>';
          return;
        }
        target.innerHTML=title+'<div class="wx-fetch"><span>'+t('privacy')+'</span><button type="button" data-wx-guidance>'+tr('moreModels')+'</button></div>';
        const button=target.querySelector('button');
        button.onclick=async()=>{
          button.disabled=true;
          button.textContent=t('waiting');
          try {
            const result=await cached('other:'+p.lat+','+p.lon+':'+start,async()=>{
              const at=Date.now(),data=await json(fusion.endpoint([p],start,1,true));
              const [values]=fusion.extract(data,p,start,1,true);
              if(!Object.values(values).some(row=>row.some(Number.isFinite))) throw Error('Missing reference forecasts');
              return {at,start,values};
            });
            if(start!==core.startAt(Date.now())) throw Error('Window changed');
            state.reference=result;
            draw();
          } catch {
            button.disabled=false;
            button.textContent=tr('moreModels');
            target.querySelector('span').textContent=t('fail');
          }
        };
      };
      draw();
    }
    function independent(native,p) {
      const direct=native?'<div class="wx-native"><div class="wx-heading"><b>'+
        source('https://www.ecmwf.int/en/forecasts/datasets/open-data','ECMWF')+' · '+tr('precip')+' ≥ 25 mm / 24 h</b>'+
        '<span>'+tr('independent')+'</span></div>'+
        '<p>'+when(native.start)+' – '+when(native.start+24*core.hour)+' UTC</p>'+
        '<div class="wx-members">'+native.percent.map((v,i)=>'<div><span>'+(i?'IFS ENS':'AIFS ENS')+'</span><b>'+v+'%</b></div>').join('')+
        '</div><small>'+tr('init')+' · '+when(native.cycle)+' UTC · '+tr('grid')+' '+native.grid.map(v=>v.toFixed(2)+'°').join(', ')+'</small></div>':'';
      const nowcast=storms?.permitted(p)?'<div class="wx-nowcast">'+
        source('https://cimss.ssec.wisc.edu/probsevere/ps/','NOAA ProbSevere v3')+
        '<button type="button" data-wx-storm>'+tr('storm')+'</button><div role="status"></div></div>':'';
      return direct+nowcast;
    }
    let expireStorm;
    function localStorm(p) {
      const load=node.querySelector('[data-wx-storm]');
      if(!load) return;
      const target=load.nextElementSibling;
      load.onclick=async()=>{
        clearTimeout(expireStorm);
        load.disabled=true;
        target.textContent=t('waiting');
        try {
          const doc=await cached('probsevere-v3',()=>storms.request(),60000);
          if(!load.isConnected) return;
          const hits=storms.select(doc,p,Date.now());
          const labels=[tr('anyStorm'),tr('hail')+' ≥ 1″',tr('gust')+' ≥ 50 kt',tr('tornado')];
          target.innerHTML='<p>'+when(doc.at)+' – '+when(doc.at+core.hour)+' UTC · '+tr('stormNote')+'</p>'+
            (hits.length?hits.map(row=>'<div class="wx-members">'+row.map((v,i)=>
              '<div><span>'+labels[i]+'</span><b>'+v+'%</b></div>').join('')+'</div>').join(''):'<p>'+tr('absent')+'</p>');
          expireStorm=setTimeout(()=>{target.textContent=tr('staleStorm');},Math.max(0,doc.at+storms.lifetime-Date.now()));
        } catch {target.textContent=tr('staleStorm');}
        finally {load.disabled=false;}
      };
    }
    function audit(el,bundle,k,prob,point,values,state) {
      const m=bundle.results[k], evaluation=state.used[k]?state.mix.results[k]:m, bin=prob==null?null:match(evaluation,prob);
      if(!core.qualified(m)) {
        el.innerHTML='<p>'+tr('withheld')+'</p>';
        return;
      }
      const bars=[['model',m.brier],['seasonal',m.seasonal],['raw',m.direct]];
      if(Number.isFinite(m.single)) bars.splice(1,0,['single',m.single]);
      const local=m.local?.[point.id];
      const max=Math.max(...bars.map(b=>b[1]));
      const low=bin && bin[1]<30;
      const i=core.keys.indexOf(k);
      el.innerHTML=(values?'<div class="wx-driver"><b>'+tr(k)+' '+levels[i]+' · '+percent(prob)+'</b>'+
        '<span>'+tr('input')+' '+values[i].toFixed(1)+' '+units[i]+'</span></div>':'')+
        comparison(k,state)+'<div class="wx-study"><b>'+tr('originalStudy')+'</b> · '+tr('test')+' · '+num(m.n)+' '+tr('sample')+' · '+esc(bundle.begin)+' – '+esc(bundle.end)+' UTC</div>'+
        '<div class="wx-performance"><div><b>'+tr('overall')+'</b> · '+num(m.events)+' '+tr('events')+
        '<p><strong>'+frac(m.skill)+'</strong> '+tr('skill')+'</p>'+
        '<small>'+tr('interval')+' · '+m.skillCI.map(frac).join(' – ')+'</small>'+
        '<div class="wx-bars">'+bars.map(([key,v])=>'<span>'+tr(key)+'</span><i aria-hidden="true"><i style="width:'+(100*v/max)+'%"></i></i><b>'+v.toFixed(4)+'</b>').join('')+'</div>'+
        '<p>'+tr('skillNote')+'</p></div><div>'+
        (local && Number.isInteger(local.events) && Number.isInteger(local.n)?'<b>'+tr('local')+' · '+esc(point.name)+'</b><p>'+
          num(local.events)+' / '+num(local.n)+' '+tr('sample')+'. '+
          (local.events<10?tr('few')+' ':'')+(local.seasonal<local.brier?tr('weaker'):'')+'</p>':'')+
        (bin?'<b>'+tr(state.used[k]?'blend':'original')+' · '+tr('bin')+' · '+bin[0]*10+'–'+(bin[0]+1)*10+'%</b><p>'+tr('overall')+' · '+num(bin[1])+' '+tr('sample')+' · '+tr('average')+' '+frac(bin[2])+' · '+tr('observed')+' '+frac(bin[3])+
          (low?' · '+tr('scarce'):'')+'</p>':'')+
        '<p>'+tr('detail')+'</p><p>'+(i<2?tr('stations')+' '+tr('localExtremes'):tr('caveat'))+'</p></div></div>';
    }
    function render(p,bundle,input,ask,failed,mix,extra,native,reference) {
      const state={mix,extra,input,reference,used:{},probabilities:{}};
      if(input) Object.assign(state,mix?fusion.predict(mix,bundle,input,extra):{probabilities:core.predict(bundle,input.x)});
      const {probabilities,used}=state;
      const more=mix && core.keys.some(k=>mix.results[k].released && probabilities[k]!=null && !used[k]);
      const names=core.keys.filter(k=>core.qualified(bundle.results[k]));
      if(!names.length) throw Error('No validated estimates');
      const active=names.reduce((a,b)=>(probabilities[b]??-1)>(probabilities[a]??-1)?b:a);
      const report=bundle.results[active];
      const untested=!report.places?.includes(p.id);
      const raw=input?input.x:null;
      const values=raw?[Math.expm1(raw[0]),raw[1],raw[2],-raw[3]]:null;
      const cards=values?core.keys.map((k,i)=>{
        const v=probabilities[k];
        const icon=root.NDAlertVisuals?.icon(icons[i])||'';
        const rare=v!=null && (match(used[k]?mix.results[k]:bundle.results[k],v)?.[1]||0)<30;
        return '<button type="button" data-wx="'+k+'" aria-expanded="false">'+
          '<span class="wx-label">'+icon+tr(k)+'</span>'+
          '<span class="wx-cut">'+levels[i]+'</span><strong>'+percent(v)+'</strong>'+
          (v==null?'<small>'+tr('input')+' '+values[i].toFixed(1)+' '+units[i]+'</small>':
            '<span class="wx-line" aria-hidden="true"><i style="width:'+(100*v)+'%"></i></span>')+
          (v!=null?'<span class="wx-origin" data-model="'+(used[k]?'blend':'original')+'">'+tr(used[k]?'blend':'original')+'</span>':'')+
          (rare?'<small>'+tr('scarce')+'</small>':'')+'</button>';
      }).join(''):'';
      const summary=credit+' · '+source('https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels?tab=overview','ERA5 · C3S')+
        ' · '+source('https://mesonet.agron.iastate.edu/request/download.phtml','IEM · METAR')+
        ' · '+source('https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/','DWD · CDC')+
        ' · '+source('https://sites.stat.washington.edu/raftery/Research/PDF/Gneiting2007jasa.pdf','Brier');
      node.innerHTML=heading(p)+'<p>'+tr('context')+'</p>'+
        (input?'<div class="wx-window">'+when(input.start)+' – '+when(input.start+24*core.hour)+' UTC</div>'+
          '<div class="wx-cards">'+cards+'</div>'+
          (core.keys.some(k=>probabilities[k]==null)?'<p>'+tr('withheld')+'</p>':'')+
          '<small class="wx-meta">'+credit+' · '+tr('updated')+' '+when(input.at)+' UTC · '+tr('grid')+' '+input.grid.map(v=>v.toFixed(2)+'°').join(', ')+
          (extra?'<br>'+source('https://open-meteo.com/en/docs/previous-runs-api','ECMWF · DWD · ECCC · CMA / Open-Meteo')+
            ' · '+tr('updated')+' '+when(extra.at)+' UTC':'')+
          ' · '+tr('separate')+(untested?' '+tr('transfer'):'')+'</small>'+
          (more?'<div class="wx-fetch"><span>'+(failed||extra?tr('unavailable')+' ':'')+t('privacy')+'</span><button type="button" data-wx-fetch>'+tr('extra')+'</button></div>':''):
          '<div class="wx-fetch"><span>'+(failed?t('fail')+' · ':'')+t('privacy')+'</span><button type="button" data-wx-fetch>'+tr('calculate')+'</button></div>')+
        '<details class="wx-method"><summary>'+tr('method')+'</summary>'+
        '<div class="wx-pick" role="group" aria-label="'+tr('hint')+'">'+names.map(k=>'<button type="button" data-wx-review="'+k+'">'+tr(k)+'</button>').join('')+'</div>'+
        '<div class="wx-scores" aria-live="polite"></div>'+
        '<small>'+summary+'</small>'+
        (untested?'':'<details class="wx-history"><summary>'+tr('history')+'</summary><div></div></details>')+'</details>'+
        independent(native,p);
      localStorm(p);
      const details=node.querySelector('details');
      const replay=history(node.querySelector('.wx-history'),bundle,p,mix);
      const pick=k=>{
        node.querySelectorAll('[data-wx-review]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wxReview===k)));
        node.querySelectorAll('[data-wx]').forEach(b=>b.setAttribute('aria-expanded',String(details.open && b.dataset.wx===k)));
        details.dataset.condition=k;
        audit(node.querySelector('.wx-scores'),bundle,k,probabilities[k],p,values,state);
        guidance(node.querySelector('.wx-guidance'),k,p,state);
        replay(k);
        const link=root.NDPredictions?.traceLink?.(l,p,k);
        if(link && input) {
          const scores=node.querySelector('.wx-scores');
          scores.insertAdjacentHTML('afterbegin',link);
          scores.querySelector('.mx-trace').onclick=()=>root.NDPredictions.capture(p,bundle,mix,input,extra);
        }
      };
      const load=node.querySelector('[data-wx-fetch]');
      if(load) load.onclick=ask;
      node.querySelectorAll('[data-wx-review]').forEach(b=>{b.onclick=()=>pick(b.dataset.wxReview);});
      node.querySelectorAll('[data-wx]').forEach(b=>{
        b.onclick=()=>{
          const key=b.dataset.wx;
          details.open=!details.open || key!==details.dataset.condition;
          pick(key);
          if(details.open && details.querySelector('summary').getBoundingClientRect().bottom>innerHeight-80)
            details.querySelector('summary').scrollIntoView({block:'center'});
        };
      });
      pick(active);
      details.ontoggle=()=>pick(details.dataset.condition);
    }
    function show(point,hours,suggestions=[],direct=false) {
      const start=core.startAt(Date.now());
      const key=JSON.stringify([point?.id,point?.name,point?.lat,point?.lon,hours,start,suggestions.map(s=>s.id)]);
      if(key===signature) return;
      signature=key;
      const id=session=Symbol();
      clearTimeout(expireStorm);
      controller?.abort();
      node.hidden=hours!==24 || (!point && !suggestions.length);
      node.replaceChildren();
      if(node.hidden) return;
      if(point && !core.supportedLatitude(point.lat)) {
        node.innerHTML=heading(point)+'<p role="status">'+tr('polar')+'</p>';
        return;
      }
      if(!point) {
        node.innerHTML=heading()+'<p>'+tr('prompt')+'</p><div class="wx-pick">'+suggestions.map(s=>
          '<button type="button" data-ref="'+esc(s.id)+'">'+esc(s.name)+'</button>').join('')+'</div>';
        return;
      }
      const valid=()=>id===session && node.isConnected && node.parentElement?.querySelector('.wx-panel')===node;
      const busy=()=>{node.innerHTML=heading(point)+'<p role="status">'+t('waiting')+'</p>';};
      const retry=()=>{
        if(!valid()) return;
        node.innerHTML=heading(point)+'<p role="status">'+t('fail')+'</p><button type="button">'+tr('calculate')+'</button>';
        node.querySelector('button').onclick=()=>{signature=null;show(point,hours);};
      };
      async function prepare() {
        busy();
        const optional=name=>cached('weather-24-'+name,()=>json('public-data/weather-'+name+'.json'),core.hour/4).catch(()=>null);
        const [bundle,data,combined,live,nativeDoc,guidanceDoc]=await Promise.all([
          cached('weather-24-model',async()=>core.validate(await json('public-data/weather-model.json'))),
          point.id?optional('outlook'):null,
          fusion?optional('fusion'):null,
          fusion && point.id?optional('fusion-live'):null,
          fusion && point.id?optional('ecmwf'):null,
          fusion && point.id?optional('guidance'):null
        ]);
        if(!valid()) return;
        let mix;
        try {if(combined) mix=fusion.validate(combined,bundle);} catch { /* Retain the base model. */ }
        const memo='gfs:'+point.lat+','+point.lon+':'+start;
        const mixMemo='fusion:'+point.lat+','+point.lon+':'+start;
        const hit=core.snapshot(data,point,Date.now()) || await peek(memo)?.catch(()=>null);
        const paired=mix && (await peek(mixMemo)?.catch(()=>null) || fusion.snapshot(live,point,Date.now()));
        const native=()=>fusion?.native(nativeDoc,point,Date.now());
        const reference=()=>fusion?.snapshot(guidanceDoc,point,Date.now(),true);
        const eligible=mix && core.keys.some(k=>mix.results[k].released);
        if(!valid()) return;
        const ask=async()=>{
          if(!valid()) return;
          if(start!==core.startAt(Date.now())) return show(point,hours);
          if(hit) {
            const button=node.querySelector('[data-wx-fetch]');
            if(button) {button.disabled=true;button.textContent=t('waiting');}
          } else busy();
          controller=new AbortController();
          const {signal}=controller;
          let input,extra=paired;
          try {
            input=hit || await cached(memo,async()=>{
              const at=Date.now();
              const raw=await json(core.endpoint([point],start),signal);
              const [x]=core.extract(raw,point,start);
              return {x,grid:[raw.latitude,raw.longitude],start,at};
            });
          } catch { /* An incomplete or failed response has no probabilities. */ }
          if(input && valid() && eligible && (!paired || hit)) {
            try {
              extra=await cached(mixMemo,async()=>{
                const at=Date.now(),raw=await json(fusion.endpoint([point],start),signal);
                const [values]=fusion.extract(raw,point,start);
                if(!fusion.groups.some((group,i)=>group.every(k=>Number.isFinite(values[k][i]))))
                  throw Error('No complete model group');
                return {at,start,values};
              },core.hour/12);
            } catch { /* An optional provider failure must not suppress GFS. */ }
          }
          if(!valid()) return;
          if(start!==core.startAt(Date.now())) return show(point,hours);
          try {render(point,bundle,input,ask,!input || !extra,mix,extra,native(),reference());} catch {retry();}
        };
        // Only deep links to known public reference points can refresh directly.
        // Personal coordinates always require a separate, explicit request.
        if(start!==core.startAt(Date.now())) return show(point,hours);
        const publicPoint=direct && data?.points?.some(p=>p.id===point.id && p.lat===point.lat && p.lon===point.lon);
        if(hit || !publicPoint) render(point,bundle,hit,ask,false,mix,paired,native(),reference());
        if(publicPoint && (!hit || (eligible && !paired))) return ask();
      }
      prepare().catch(retry);
    }
    return show;
  }
  if(core) root.NDWeatherPanel={attach:panel};
})(window);
