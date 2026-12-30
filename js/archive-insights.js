/* Date-based analysis of the selected archive. An absent day is never a zero. */
(function (root) {
  'use strict';
  const {esc, lang} = root.NDCore;
  const words = {
    trends: ['趋势','Trends','Tendencias','Tendances','Tendenze','トレンド'],
    daily: ['每日记录 · UTC','Daily records · UTC','Registros diarios · UTC','Relevés quotidiens · UTC','Record giornalieri · UTC','日次記録 · UTC'],
    average: ['7 天移动平均','7-day moving average','Media móvil de 7 días','Moyenne mobile sur 7 jours','Media mobile a 7 giorni','7日移動平均'],
    season: ['各月每日平均记录数','Seasonality · records per reporting day','Estacionalidad · registros por día con datos','Saisonnalité · relevés par jour avec données','Stagionalità · record per giorno con dati','季節性 · 記録日あたりの平均件数'],
    year: ['同比变化','Year over year','Variación interanual','Variation annuelle','Variazione annua','前年比'],
    days: ['可比较的天数','Matched days','Días comparables','Jours comparables','Giorni comparabili','比較可能な日数'],
    month: ['环比变化','Month over month','Variación mensual','Évolution mensuelle','Variazione mensile','前月比'],
    pairs: ['仅比较筛选范围内来源相同、双方均有记录且已结束的 UTC 对应日。缺少日期或来源不同的记录不计入变化。','Totals compare completed UTC dates in the filter with the same day in the previous month or year. Both dates must have records from the same sources.','Se comparan las fechas UTC completas del filtro con el mismo día del mes o año anterior. Ambas fechas deben tener registros de las mismas fuentes.','Les totaux comparent les jours UTC révolus du filtre au même jour du mois ou de l’année précédente. Les deux dates doivent présenter des relevés des mêmes sources.','I totali confrontano i giorni UTC conclusi del filtro con lo stesso giorno del mese o anno precedente. Entrambe le date devono avere record dalle stesse fonti.','絞り込み範囲内の終了した UTC 日を前月または前年の同じ日と比較します。両方に同じデータ元の記録がある日だけを集計します。'],
    noPairs: ['当前筛选条件下没有可比日期。','No comparable dates in this selection.','No hay fechas comparables en la selección.','Aucune date comparable dans cette sélection.','Nessuna data confrontabile nella selezione.','選択した範囲に比較できる日がありません。'],
    base: ['百分比以较早时段对应日的记录数为分母。','The percentage change uses the earlier period’s matched records as its denominator.','El cambio porcentual se calcula sobre los registros comparables del periodo anterior.','Le pourcentage est calculé sur les relevés comparables de la période précédente.','La variazione percentuale si basa sui record confrontabili del periodo precedente.','変化率の分母は比較元の期間の対応日の記録件数です。'],
    matched: ['按对应日比较','Matched-day comparisons','Comparaciones por días equivalentes','Comparaisons à jours équivalents','Confronti tra giorni equivalenti','対応する日ごとの比較'],
    profile: ['筛选概况','Selection profile','Perfil de la selección','Profil de la sélection','Profilo della selezione','選択範囲の概要'],
    reported: ['有记录的天数','Days with records','Días con registros','Jours avec relevés','Giorni con record','記録日数'],
    peak: ['记录最多的一天','Busiest day','Día con más registros','Jour le plus renseigné','Giorno con più record','記録が最も多い日'],
    leadingType: ['记录最多的类型','Most reported hazard','Tipo con más registros','Aléa le plus signalé','Pericolo più segnalato','最多の災害種別'],
    leadingPlace: ['记录最多的地区','Region with most records','Región con más registros','Région avec le plus de relevés','Regione con più record','記録件数の多い地域'],
    undated: ['日期不明','Undated','Sin fecha','Sans date','Senza data','日付不明'],
    spike: ['记录数异常增加','Unusual increases in records','Aumentos inusuales de registros','Hausses inhabituelles des relevés','Aumenti insoliti dei record','記録件数の急増'],
    checked: ['可检验天数','Days assessed','Días evaluados','Jours analysés','Giorni valutati','評価日数'],
    caution: ['记录数反映采集情况，不能用于预警或预测。','Collection changes can affect record counts. These flags are for archive review only.','La recopilación puede afectar al recuento. Las marcas solo sirven para revisar el archivo.','La collecte influe sur les totaux. Ces repères servent uniquement à examiner les archives.','La raccolta può influire sui conteggi. Le segnalazioni servono solo a esaminare l’archivio.','収集状況で件数は変わります。この印はアーカイブの確認用です。'],
    median: ['此前 28 天中位数','Prior 28-day median','Mediana de los 28 días anteriores','Médiane des 28 jours précédents','Mediana dei 28 giorni precedenti','直前28日間の中央値'],
    cut: ['阈值','Threshold','Umbral','Seuil','Soglia','しきい値'],
    baseline: ['请在单一来源中选择连续至少 29 个已结束且有记录的 UTC 日。档案缺失时不进行检验。','Use a single source with records on at least 29 consecutive completed UTC days. Missing archives prevent assessment.','Elige una fuente con registros en al menos 29 días UTC completos consecutivos. No se evalúan archivos incompletos.','Choisissez une source avec des relevés sur au moins 29 jours UTC consécutifs révolus. Une archive manquante empêche l’analyse.','Scegli una fonte con record per almeno 29 giorni UTC consecutivi conclusi. Gli archivi mancanti impediscono la verifica.','一つのデータ元で、終了した UTC 日の記録が29日間以上連続する範囲を選択してください。アーカイブ欠損時は評価できません。'],
    method: ['规则说明','How this works','Cómo se calcula','Méthode','Metodo','判定方法'],
    rule: ['若一个完整 UTC 日的记录数高于此前 28 天中位数，且增幅超过中位数的一半、5 条记录和 3 倍校正后的绝对中位差（1.4826 × MAD），则标记该日。采集情况可能影响结果。此标记不是预警或预测。','A completed UTC day is flagged if its count exceeds the prior 28-day median by more than all three limits — 50% of that median, 5 records and 3 scaled median absolute deviations (1.4826 × MAD). Collection changes can affect counts. This is an archive check only, never a warning or forecast.','Se marca un día UTC completo si el aumento sobre la mediana de los 28 días previos supera los tres límites — 50% de esa mediana, 5 registros y 3 desviaciones absolutas medianas ajustadas (1,4826 × MAD). La recopilación influye en el resultado. No es un aviso ni un pronóstico.','Un jour UTC révolu est signalé si la hausse par rapport à la médiane des 28 jours précédents dépasse les trois seuils — 50 % de cette médiane, 5 relevés et 3 écarts absolus médians corrigés (1,4826 × MAD). La collecte peut influencer le résultat. Ce calcul ne constitue ni une alerte ni une prévision.','Si evidenzia un giorno UTC concluso se l’aumento rispetto alla mediana dei 28 giorni precedenti supera tutte e tre le soglie — il 50% della mediana, 5 record e 3 deviazioni assolute mediane corrette (1,4826 × MAD). La raccolta può incidere sui risultati. Non è un avviso o una previsione.','完了した UTC 日の記録数が直前28日間の中央値を上回り、増加幅が中央値の50%、5件、補正した中央絶対偏差（1.4826 × MAD）の3倍のすべてを超える場合に表示します。収集状況に左右される記録の集計で、警報や予測ではありません。'],
    steady: ['已检验的日期均未超过阈值。','No assessed days exceeded the threshold.','Ningún día evaluado superó el umbral.','Aucun jour analysé ne dépasse le seuil.','Nessun giorno valutato ha superato la soglia.','評価した日のうち、しきい値を超えた日はありません。'],
    note: ['按已筛选的存档记录统计。空白表示无匹配记录。平均值仅使用有记录的日期，7 天均值要求连续 7 天均有记录。','Counts use matching archive records. Blanks mean no matching records. Averages use only days with records. The 7-day line requires seven consecutive reporting days.','Los recuentos usan el archivo filtrado. Los huecos indican que no hay registros coincidentes. Las medias usan días con datos y la línea requiere siete días consecutivos.','Les décomptes utilisent les archives filtrées. Les blancs indiquent une absence de relevés correspondants. Les moyennes utilisent les jours avec relevés et la courbe exige sept jours consécutifs.','I conteggi usano i record filtrati. I vuoti indicano giorni senza record corrispondenti. Le medie usano i giorni con dati e la linea richiede sette giorni consecutivi.','絞り込まれたアーカイブ記録を集計しています。空白は一致する記録がない日です。平均は記録のある日のみを使用し、7日移動平均は7日連続で記録がある場合のみ表示します。'],
    coverage: ['各来源有记录的天数','Days with records by source','Días con datos por fuente','Jours avec relevés par source','Giorni con dati per fonte','データ元別の記録日数'],
    coverageNote: ['有记录不代表采集完整。缺少记录不等于没有灾害。','Days with records may have gaps. Missing records do not mean there were no hazards.','Los días con registros pueden tener lagunas. La falta de registros no indica ausencia de peligros.','La collecte peut être partielle. L’absence de relevés ne signifie pas qu’il n’y a eu aucun événement.','La raccolta può essere parziale. L’assenza di record non implica l’assenza di pericoli.','記録がある日でも収集に漏れがあり得ます。記録がないことは、災害がなかったことを意味しません。'],
    rank: ['国家和地区排名','Country and region rankings','Clasificación por país y región','Classement par pays et région','Classifica per paese e regione','国・地域ランキング'],
    share: ['复制链接','Copy link','Copiar enlace','Copier le lien','Copia link','リンクをコピー'],
    copied: ['已复制链接','Link copied','Enlace copiado','Lien copié','Link copiato','リンクをコピーしました'],
    image: ['下载图表 (SVG)','Save chart (SVG)','Guardar gráfico (SVG)','Enregistrer le graphique (SVG)','Salva grafico (SVG)','グラフを保存 (SVG)'],
    imageError: ['图表导出失败，请重试或使用其他格式。','Could not save the chart. Try another format.','No se pudo guardar el gráfico. Prueba otro formato.','Échec de l’enregistrement. Essayez un autre format.','Impossibile salvare il grafico. Prova un altro formato.','グラフを保存できません。別の形式をお試しください。'],
    saved: ['已存视图','Saved views','Vistas guardadas','Vues enregistrées','Viste salvate','保存した表示'],
    save: ['保存视图','Save view','Guardar vista','Enregistrer','Salva vista','表示を保存'],
    remove: ['移除','Remove','Eliminar','Supprimer','Rimuovi','削除'],
    viewName: ['视图名称','View name','Nombre de la vista','Nom de la vue','Nome della vista','表示名'],
    required: ['请输入视图名称。','Enter a view name.','Escribe un nombre para la vista.','Saisissez un nom de vue.','Inserisci il nome della vista.','表示名を入力してください。'],
    local: ['此浏览器按语言保存最多 12 个视图。仅保存已应用的筛选条件和图表设置，打开时将使用最新可用档案。','Save up to 12 views per language in this browser. Reopening applies the saved filters and chart settings to the available archive.','Guarda hasta 12 vistas por idioma en este navegador. Al abrirlas se aplican los filtros y ajustes al archivo disponible.','Enregistrez jusqu’à 12 vues par langue dans ce navigateur. Les filtres et réglages s’appliquent aux archives disponibles à la réouverture.','Salva fino a 12 viste per lingua in questo browser. Alla riapertura i filtri e le opzioni si applicano all’archivio disponibile.','言語ごとに12件までこのブラウザに保存できます。開くと現在利用可能なアーカイブに保存した絞り込み条件とグラフ設定が適用されます。'],
    duplicate: ['此名称已存在。','Choose a different name.','Elige otro nombre.','Choisissez un autre nom.','Scegli un altro nome.','別の名前を選んでください。'],
    full: ['请先移除一个视图。','Remove a view to make room.','Elimina una vista para crear espacio.','Supprimez une vue pour libérer de la place.','Rimuovi una vista per liberare spazio.','先に表示を一つ削除してください。'],
    blocked: ['无法保存到此浏览器。请复制链接。','Browser storage is unavailable. Use Copy link instead.','Almacenamiento no disponible. Usa Copiar enlace.','Stockage indisponible. Utilisez Copier le lien.','Memoria non disponibile. Usa Copia link.','ブラウザに保存できません。リンクをコピーしてください。'],
    stored: ['视图已保存','View saved','Vista guardada','Vue enregistrée','Vista salvata','表示を保存しました'],
    removed: ['视图已移除','View removed','Vista eliminada','Vue supprimée','Vista rimossa','表示を削除しました'],
    export: ['导出匹配记录 (CSV)','Export matching records (CSV)','Exportar registros (CSV)','Exporter les relevés (CSV)','Esporta record (CSV)','一致する記録を出力 (CSV)'],
    comparisonCsv: ['导出比较记录 (CSV)','Export compared records (CSV)','Exportar registros comparados (CSV)','Exporter les relevés comparés (CSV)','Esporta record confrontati (CSV)','比較した記録を出力 (CSV)'],
    swipe: ['左右滚动浏览完整图表。','Scroll sideways to see the full chart.','Desliza para ver el gráfico completo.','Faites défiler horizontalement pour voir tout le graphique.','Scorri in orizzontale per vedere il grafico completo.','横にスクロールしてグラフ全体を確認できます。'],
    language: ['请切换到链接的原始语言以查看筛选结果','Switch to the shared view’s language to restore localized filters','Cambia al idioma original para recuperar los filtros','Sélectionnez la langue d’origine pour rétablir les filtres','Seleziona la lingua originale per ripristinare i filtri','フィルターを復元するには共有元の言語に切り替えてください']
  };
  const t = key => words[key][['zh','en','es','fr','it','ja'].indexOf(lang())] || words[key][1];
  const number = n => n.toLocaleString(lang(),{maximumFractionDigits:1});
  const dayKey = ms => new Date(ms).toISOString().slice(0,10);
  const dayMs = 86400000;

  function summarize(rows,{complete=true,today=dayKey(Date.now())}={}) {
    const days = new Map(), feeds = new Map();
    for (const {day,feed} of rows) {
      if (!day) continue;
      if (!days.has(day)) days.set(day,{count:0,sources:new Set()});
      const entry = days.get(day);
      entry.count++;
      entry.sources.add(feed);
      if (!feeds.has(feed)) feeds.set(feed,new Map());
      const months = feeds.get(feed), month = day.slice(0,7);
      if (!months.has(month)) months.set(month,new Set());
      months.get(month).add(day);
    }
    const dates = [...days.keys()].sort();
    const seasons = Array.from({length:12},()=>({count:0,size:0}));
    const years = new Map(), periods = new Map();
    function compare(group, key, previous, prior, entry) {
      if (!prior || !entry.sources.size || prior.sources.size!==entry.sources.size ||
          ![...entry.sources].every(source=>source && prior.sources.has(source))) return;
      if (!group.has(key)) group.set(key,{previous,before:0,after:0,size:0});
      const pair = group.get(key);
      pair.before += prior.count;
      pair.after += entry.count;
      pair.size++;
    }
    for (const day of dates) {
      const entry = days.get(day);
      const month = seasons[Number(day.slice(5,7))-1];
      month.count += entry.count;
      month.size++;
      if (complete && day < today) {
        // Compare literal date keys. A leap day or March 31 cannot roll over
        // into another month to create a match that never existed.
        const year = Number(day.slice(0,4));
        const previous = dayKey(Date.UTC(year,Number(day.slice(5,7))-2,1)).slice(0,7);
        compare(years,year,year-1,days.get((year-1)+day.slice(4)),entry);
        compare(periods,day.slice(0,7),previous,days.get(previous+day.slice(7)),entry);
      }
      const end = Date.parse(day);
      let sum = 0;
      for (let offset=0; offset<7; offset++) {
        const match = days.get(dayKey(end-offset*dayMs));
        if (!match) break;
        sum += match.count;
        if (offset===6) entry.average = sum/7;
      }
    }
    return {days,dates,seasons,years,periods,feeds};
  }

  // Screen for unusually high archived counts, never for danger. A gap,
  // a feed change, or an unfinished day makes a baseline ineligible.
  function increases(days,month,{complete=true,today=dayKey(Date.now())}={}) {
    const result = {checked:0,flags:[]};
    if (!complete) return result;
    // Do not opportunistically test a single-source stretch in a mixed
    // selection. A source entering or leaving the archive changes the series.
    let source;
    for (const entry of days.values()) {
      const [feed] = entry.sources;
      if (entry.sources.size!==1 || !feed || (source && source!==feed)) return result;
      source = feed;
    }
    function median(values) {
      const sorted = values.sort((a,b)=>a-b);
      const middle = sorted.length/2;
      return (sorted[middle-1]+sorted[middle])/2;
    }
    for (const [day,entry] of days) {
      if (!day.startsWith(month) || day>=today) continue;
      const end = Date.parse(day);
      const sample = [];
      for (let i=1;i<=28;i++) {
        const previous = days.get(dayKey(end-i*dayMs));
        if (!previous) break;
        sample.push(previous.count);
      }
      if (sample.length!==28) continue;
      result.checked++;
      const middle = median(sample);
      const mad = median(sample.map(n=>Math.abs(n-middle)));
      const threshold = middle + Math.max(5,middle*.5,3*1.4826*mad);
      if (entry.count>threshold) result.flags.push({day,count:entry.count,middle,threshold});
    }
    result.flags.sort((a,b)=>a.day.localeCompare(b.day));
    return result;
  }

  function profile(rows,scope,sourceNames,text,{location,category,labels,countries}) {
    if (!rows.length) return '';
    const daily = new Map(), feeds = new Map(), groups = new Map();
    let peak = '', first = '', last = '', undated = 0;
    const noPlace = text('noPlace');
    for (const {feed,day,type,places} of rows) {
      feeds.set(feed,(feeds.get(feed)||0)+1);
      if (!category && type) groups.set(type,(groups.get(type)||0)+1);
      if (!location) {
        for (const place of places) {
          if (place===noPlace || (countries && !countries.has(place))) continue;
          groups.set(place,(groups.get(place)||0)+1);
        }
      }
      if (!day) { undated++; continue; }
      if (!first || day<first) first = day;
      if (!last || day>last) last = day;
      daily.set(day,(daily.get(day)||0)+1);
      if (!peak || daily.get(day)>daily.get(peak)) peak = day;
    }
    const [leader] = [...groups].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],lang()));
    const fact = (label,value) => '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>';
    return '<section class="archive-profile"><header><span>'+t('profile')+'</span><h3>'+esc(scope)+'</h3></header><dl>'+
      fact(text('records'),number(rows.length)) + fact(t('reported'),daily.size ? number(daily.size) : '—') +
      (peak ? fact(t('peak'),peak+' · '+number(daily.get(peak))) : '') +
      (leader ? fact(t(location ? 'leadingType' : 'leadingPlace'),(location ? leader[0] : labels(leader[0]))+' · '+number(leader[1])) : '') +
      (undated ? fact(t('undated'),number(undated)) : '') +
      '</dl><p class="hist-caption">'+(first ? first+' – '+last+' UTC · ' : '')+
      [...feeds].map(([id,count])=>esc(sourceNames[id])+' '+number(count)).join(' · ')+'</p></section>';
  }

  function calendar(month,days) {
    const start = Date.parse(month+'-01');
    const date = new Date(start);
    const count = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
    const dates = Array.from({length:count},(_,i)=>dayKey(start+i*dayMs));
    const max = Math.max(...dates.map(d=>days.get(d)?.count || 0));
    const week = new Intl.DateTimeFormat(lang(),{weekday:'short',timeZone:'UTC'});
    const headings = Array.from({length:7},(_,i)=>'<span>'+esc(week.format(Date.UTC(2024,0,i+1)))+'</span>');
    return '<div class="archive-calendar">'+headings.join('')+dates.map((day,i)=>{
      const entry = days.get(day);
      const offset = i===0 ? 'grid-column:'+((date.getUTCDay()+6)%7+1)+';' : '';
      const style = offset+(entry ? '--heat:'+Math.round(12+55*Math.sqrt(entry.count/max))+'%' : '');
      const inner = '<time datetime="'+day+'">'+(i+1)+'</time><strong>'+(entry ? number(entry.count) : '—')+'</strong>';
      return entry ? '<button type="button" data-hist="day" value="'+day+'" aria-label="'+day+' · '+number(entry.count)+'" style="'+style+'">'+inner+'</button>' :
        '<div style="'+style+'">'+inner+'</div>';
    }).join('')+'</div>';
  }

  function dailyPlot(month, days) {
    const dates = [...days.keys()].filter(day=>day.startsWith(month)).sort();
    const max = Math.max(...dates.map(d=>Math.max(days.get(d).count,days.get(d).average || 0)));
    const scale = n=>192-150*n/max;
    const width = Math.max(470,dates.length*28+70);
    const step = (width-66)/dates.length;
    const marks = [], segments = [];
    let previous;
    for (const [i,day] of dates.entries()) {
      const {count,average} = days.get(day);
      const x = 52+(i+.5)*step;
      const label = day+' · '+number(count)+(average ? ' · '+t('average')+' '+number(average) : '');
      marks.push('<g data-chart-value="'+esc(label)+'" aria-label="'+esc(label)+'" tabindex="-1" role="button">'+
        '<rect x="'+(x-9)+'" y="'+scale(count)+'" width="18" height="'+(192-scale(count))+'" rx="2.4" fill="#4c8df6"/>'+
        '<text x="'+x+'" y="212" text-anchor="middle">'+day.slice(-2)+'</text><title>'+esc(label)+'</title></g>');
      if (average) {
        const y = scale(average);
        if (previous && Date.parse(day)-previous.date===dayMs) {
          segments.push('<polyline points="'+previous.x+','+previous.y+' '+x+','+y+'" stroke="#f9ab00"/>');
        }
        segments.push('<circle cx="'+x+'" cy="'+y+'" r="3" fill="#f9ab00"/>');
        previous = {date:Date.parse(day),x,y};
      }
    }
    const ticks = root.NDHistoryPlots.numericTicks(max).map(n=>'<text x="42" y="'+(scale(n)+4)+'" text-anchor="end">'+number(n)+'</text>'+
      '<line x1="50" x2="'+(width-10)+'" y1="'+scale(n)+'" y2="'+scale(n)+'"/>');
    return '<div class="hist-plot-scroll" tabindex="0" role="region" aria-label="'+esc(t('daily'))+'"><svg class="hist-plot" role="group" aria-label="'+esc(t('daily')+' · '+month)+'" viewBox="0 0 '+width+' 230" style="width:'+width+'px">'+
      '<text x="12" y="19">'+month+' · '+t('daily')+'</text>'+ticks.join('')+'<g class="hist-plot-marks">'+marks.join('')+
      '<g pointer-events="none">'+segments.join('')+'</g></g></svg></div>';
  }

  function matchedTable(group,title,text,complete) {
    const change = new Intl.NumberFormat(lang(),{signDisplay:'exceptZero'});
    const percent = new Intl.NumberFormat(lang(),{signDisplay:'exceptZero',style:'percent',maximumFractionDigits:1});
    const columns = [text('time'),t('days'),text('count'),'Δ','Δ %'];
    const content = [...group].reverse().map(([period,pair])=>{
      const delta = pair.after - pair.before;
      const values = [number(pair.size),number(pair.before)+' → '+number(pair.after),change.format(delta),percent.format(delta/pair.before)];
      return '<tr role="row"><th scope="row" role="rowheader">'+pair.previous+' → '+period+'</th>'+
        values.map((value,i)=>'<td role="cell"><span aria-hidden="true">'+esc(columns[i+1])+'</span>'+esc(value)+'</td>').join('')+'</tr>';
    }).join('');
    return '<section><h3>'+title+'</h3>'+(content ?
      '<div class="hist-values-scroll archive-pairs" tabindex="0" role="region" aria-label="'+title+'"><table role="table"><thead><tr>'+
      columns.map(label=>'<th scope="col">'+esc(label)+'</th>').join('')+
      '</tr></thead><tbody role="rowgroup">'+content+'</tbody></table></div>' : '<p>'+ (complete ? t('noPairs') : text('missingArchives')) +'</p>')+'</section>';
  }

  function anomalyCard(days,month,complete,text) {
    const {checked,flags} = increases(days,month,{complete});
    const rows = flags.map(({day,count,middle,threshold})=>'<tr><th scope="row"><button data-hist="day" type="button" value="'+day+'">'+day+
      '</button></th><td>'+number(count)+'</td><td>'+number(middle)+'</td><td>&gt; '+number(Math.floor(threshold))+'</td></tr>').join('');
    return '<section class="archive-card archive-check"><header><h3>'+t('spike')+'</h3><span>'+month+' · UTC</span></header>'+
      (checked ? '<p>'+t('checked')+' · '+number(checked)+'</p>'+(rows ?
        '<div class="hist-values-scroll" tabindex="0" role="region" aria-label="'+t('spike')+'"><table><thead><tr>'+['UTC',text('count'),t('median'),t('cut')].map(k=>'<th scope="col">'+esc(k)+'</th>').join('')+
        '</tr></thead><tbody>'+rows+'</tbody></table></div>' : '<p>'+t('steady')+'</p>') : '<p>'+t('baseline')+'</p>') +
      (checked ? '<p class="hist-caption">'+t('caution')+'</p>' : '')+
      '<details><summary>'+t('method')+'</summary><p class="hist-caption">'+t('rule')+'</p></details></section>';
  }

  function trends(rows, {month, labels, sourceNames, text, countries, complete=true, location=''}) {
    const {days,dates,seasons,years,periods,feeds} = summarize(rows,{complete});
    if (!dates.length) return '<p>'+text('noData')+'</p>';
    const months = [...new Set(dates.map(d=>d.slice(0,7)))].reverse();
    if (!months.includes(month)) month = months[0];
    const options = months.map(m=>'<option'+(m===month?' selected':'')+'>'+m+'</option>');
    const formatter = new Intl.DateTimeFormat(lang(),{month:'short',timeZone:'UTC'});
    const means = seasons.map(m=>m.size ? m.count/m.size : null);
    const peak = Math.max(...means);
    const rankings = new Map();
    for (const row of rows) {
      for (const place of row.places) {
        if ((location && place!==location) || place===text('noPlace') || (countries && !countries.has(place))) continue;
        rankings.set(place,(rankings.get(place)||0)+1);
      }
    }
    const rank = [...rankings].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])).slice(0,10);
    const rankingsHtml = rank.map(([place,count])=>'<li><button type="button" data-place="'+esc(place)+'"><span>'+esc(labels(place))+'</span><strong>'+number(count)+'</strong></button></li>');
    const timeline = months.map(m=>'<tr><th scope="row">'+m+'</th>'+[...feeds.values()].map(series=>{
      const [year,month] = m.split('-').map(Number);
      const monthLength = new Date(Date.UTC(year,month,0)).getUTCDate();
      const size = series.get(m)?.size;
      return '<td>'+(size ? '<span class="archive-meter" style="--share:'+100*size/monthLength+'%">'+size+'</span>' : '—')+'</td>';
    }).join('')+'</tr>');
    return '<p class="hist-caption">'+t('note')+'</p><div class="archive-card"><div class="hist-controls"><label>'+t('daily')+
      '<select data-filter="trend-month">'+options.join('')+'</select></label><span class="archive-key">'+t('average')+'</span></div>'+
      dailyPlot(month,days)+'</div><div class="archive-grid"><section><h3>'+month+' · UTC</h3>'+calendar(month,days)+'</section>'+
      '<section><h3>'+t('season')+'</h3><div class="archive-season">'+means.map((mean,i)=>
        '<div><span>'+esc(formatter.format(Date.UTC(2024,i,1)))+'</span><i style="width:'+100*mean/peak+'%"></i><strong>'+(mean ? number(mean) : '—')+'</strong></div>').join('')+
      '</div></section></div>'+anomalyCard(days,month,complete && feeds.size===1,text)+
      '<div class="archive-matched"><h3>'+t('matched')+'</h3><p class="hist-caption">'+t('pairs')+' '+t('base')+'</p><div class="archive-grid">'+
      matchedTable(periods,t('month'),text,complete)+matchedTable(years,t('year'),text,complete)+'</div></div>'+
      '<div class="archive-grid"><section><h3>'+t('coverage')+'</h3><p class="hist-caption">'+t('coverageNote')+'</p><div class="hist-values-scroll"><table><thead><tr><th>UTC</th>'+
      [...feeds.keys()].map(feed=>'<th>'+esc(sourceNames[feed])+'</th>').join('')+'</tr></thead><tbody>'+timeline.join('')+'</tbody></table></div></section>'+
      '<section><h3>'+t('rank')+'</h3><p class="hist-caption">'+text('overlap')+'</p><ol>'+rankingsHtml.join('')+'</ol>'+(rank.length?'':'—')+'</section></div>';
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }

  // Only chart options are stored. Localized places are keyed to the language
  // in which they were selected, as they are in copied links.
  const viewKey = ()=>'geowarning.analytics.views.v1.'+lang();
  function savedViews() {
    try {
      const list = JSON.parse(root.localStorage.getItem(viewKey()) || '[]');
      if (!Array.isArray(list)) return [];
      return list.filter(v=>typeof v?.name==='string' && v.name.trim() && v.name.length<=60 &&
        typeof v.query==='string' && v.query.length<=8192 &&
        new URLSearchParams(v.query).get('locale')===lang()).slice(0,12);
    } catch { return null; }
  }
  function storeView(name,params) {
    const list = savedViews();
    if (!list) return 'blocked';
    if (params) {
      name = name.trim();
      if (!name || name.length>60) return 'required';
      if (list.some(v=>v.name===name)) return 'duplicate';
      if (list.length>=12) return 'full';
      const query = new URLSearchParams({category:'analytics',...params,locale:lang()}).toString();
      if (query.length>8192) return 'blocked';
      list.unshift({name,query});
    } else {
      const index = list.findIndex(v=>v.name===name);
      if (index===-1) return 'removed';
      list.splice(index,1);
    }
    try {
      root.localStorage.setItem(viewKey(),JSON.stringify(list));
      return params ? 'stored' : 'removed';
    } catch { return 'blocked'; }
  }
  function library(views) {
    if (!views) return '<p role="status">'+t('blocked')+'</p>';
    return '<p class="hist-caption">'+t('local')+'</p><div class="hist-controls">'+
      '<label>'+t('viewName')+'<input type="text" maxlength="60" data-view-name autocomplete="off"></label>'+
      '<button type="button" data-hist="save-view">'+t('save')+'</button></div><output role="status"></output>'+
      '<ul>'+views.map(({name})=>'<li><button type="button" data-hist="open-view" value="'+esc(name)+'">'+esc(name)+'</button>'+
        '<button type="button" data-hist="remove-view" aria-label="'+esc(t('remove')+' '+name)+'" value="'+esc(name)+'">'+t('remove')+'</button></li>').join('')+
      '</ul>';
  }

  async function csv(rows,labels,sourceNames,decode=row=>row,inScope=()=>true) {
    const field = value => {
      const str = String(value ?? '');
      const prefix = typeof value==='string' && /^\s*[=+@-]/.test(str) ? "'" : '';
      return '"' + prefix + str.replaceAll('"','""') + '"';
    };
    const chunks = ['\uFEFFtime_utc,source,hazard,places,severity,magnitude,latitude,longitude,title'];
    for (let start=0; start<rows.length; start+=2000) {
      if (start) await new Promise(resolve=>setTimeout(resolve,0));
      if (!inScope()) return;
      const lines = [];
      for (let i=start;i<Math.min(start+2000,rows.length);i++) {
        const r = decode(rows[i]);
        lines.push([
          r.day ? new Date(r.time).toISOString() : '', sourceNames[r.feed],
          r.type, r.places.map(labels).join(' | '), r.severity, r.origin?.magnitude ?? r.detail?.magnitude,
          r.xy?.[1], r.xy?.[0], r.title
        ].map(field).join(','));
      }
      chunks.push('\r\n'+lines.join('\r\n'));
    }
    download(new Blob(chunks,{type:'text/csv;charset=utf-8'}),'geowarning-archive.csv');
  }

  function chartGraphic(svg,caption) {
    const copy = svg.cloneNode(true);
    const {width,height} = svg.viewBox.baseVal;
    // Measure the exported font so that CJK captions and long localized
    // series names stay inside the viewBox on both export paths.
    const ruler = document.createElement('canvas').getContext('2d');
    ruler.font = '13px sans-serif';
    const lines = [];
    for (const line of caption.split('\n')) {
      let current = '';
      for (const token of line.split(/(\s+|[\u3000-\u9fff])/u)) {
        if (!token) continue;
        if (current && ruler.measureText(current+token).width>width-30) {
          lines.push(current.trim());
          current = '';
        }
        if (ruler.measureText(token).width>width-30) {
          for (const ch of token) {
            if (ruler.measureText(current+ch).width>width-30) { lines.push(current); current=''; }
            current+=ch;
          }
        } else current+=token;
      }
      if (current.trim()) lines.push(current.trim());
    }
    // The responsive key lives outside the scrolling graphic on screen.
    // Recreate its colors inside the SVG so downloaded charts retain the key.
    const series = Array.from(svg.closest('.hist-plot-scroll')?.previousElementSibling?.querySelectorAll('.hist-source-key span') || []);
    const top = 16+20*(lines.length+series.length);
    copy.removeAttribute('style');
    copy.removeAttribute('class');
    copy.setAttribute('viewBox','0 -'+top+' '+width+' '+(height+top));
    copy.setAttribute('width',width);
    copy.setAttribute('height',height+top);
    const captions = lines.map((line,i)=>{
      const title = document.createElementNS(svg.namespaceURI,'text');
      title.textContent = line;
      title.setAttribute('x','12');
      title.setAttribute('y',22-top+i*20);
      return title;
    });
    for (const [i,entry] of series.entries()) {
      const y=22-top+(lines.length+i)*20;
      const key=document.createElementNS(svg.namespaceURI,'circle');
      key.setAttribute('cx','18');
      key.setAttribute('cy',y-4);
      key.setAttribute('r',5);
      key.setAttribute('fill',entry.querySelector('i').style.backgroundColor);
      const name=document.createElementNS(svg.namespaceURI,'text');
      name.setAttribute('x',31);
      name.setAttribute('y',y);
      name.textContent=entry.textContent;
      captions.push(key,name);
    }
    const style = document.createElementNS(svg.namespaceURI,'style');
    style.textContent = 'text{font:13px sans-serif;fill:#e5f1ff} line{stroke:#405569;stroke-dasharray:3 4} polyline{fill:none;stroke-width:2.5;stroke-linejoin:round}';
    const background = document.createElementNS(svg.namespaceURI,'rect');
    background.setAttribute('y',-top);
    background.setAttribute('width',width);
    background.setAttribute('height',height+top);
    background.setAttribute('fill','#0a1929');
    copy.querySelectorAll('[tabindex]').forEach(node=>node.removeAttribute('tabindex'));
    copy.querySelectorAll('[role="button"]').forEach(node=>node.removeAttribute('role'));
    copy.setAttribute('role','img');
    copy.prepend(style,background,...captions);
    return {blob:new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}),width,height:height+top};
  }
  async function image(svg,caption,format='svg') {
    const {blob,width,height} = chartGraphic(svg,caption);
    if (format==='svg') return download(blob,'geowarning-chart.svg');
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      await new Promise((resolve,reject)=>{
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      // Bound memory for large archives on phones while keeping crisp text.
      const scale = Math.min(2,8192/width,8192/height,Math.sqrt(8000000/(width*height)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width*scale);
      canvas.height = Math.ceil(height*scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0a1929';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const output = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if (!output) throw Error('PNG unavailable');
      download(output,'geowarning-chart.png');
    } finally { URL.revokeObjectURL(url); }
  }

  async function copyLink(container,params) {
    const url = new URL(root.location.href);
    url.search = '';
    url.hash = '/analytics?'+new URLSearchParams({category:'analytics',...params});
    try {
      await navigator.clipboard.writeText(url.href);
      container.textContent = t('copied');
    } catch {
      const input = document.createElement('input');
      input.readOnly = true;
      input.value = url.href;
      input.setAttribute('aria-label',t('share'));
      container.replaceChildren(input);
      input.select();
    }
  }

  root.NDArchiveInsights = {trends, profile, t, copyLink, csv, image, savedViews, storeView, library, summarize, increases};
})(window);
