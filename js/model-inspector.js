/* Read-only presentation of the exact model trace. No fetching, fitting or scoring here. */
(function (root) {
  'use strict';
  const languages = ['en', 'zh', 'es', 'fr', 'it', 'ja'];
  const phrases = {
    sample: 'Worked example|计算示例|Ejemplo resuelto|Exemple détaillé|Esempio svolto|計算例',
    window: 'Forecast window|预报时段|Periodo del pronóstico|Période de prévision|Periodo di previsione|予報期間',
    source: 'Source|数据源|Fuente|Source|Fonte|出典',
    point: 'Grid point|网格点|Punto de malla|Point de grille|Punto di griglia|格子点',
    output: 'Result|结果|Resultado|Résultat|Risultato|結果',
    used: 'Used|已使用|Usado|Utilisé|Usato|使用',
    unused: 'Excluded|已排除|Excluido|Écarté|Escluso|対象外',
    changed: 'Edited|已调整|Modificado|Modifié|Modificato|変更済み',
    available: 'Available|可用|Disponible|Disponible|Disponibile|利用可能',
    raw: 'Physical value|物理量|Valor físico|Valeur physique|Valore fisico|物理量',
    feature: 'Feature|特征|Variable|Variable|Variabile|特徴量',
    x: 'Model input|模型输入|Entrada|Entrée|Ingresso|モデル入力',
    variables: 'P precipitation (mm) · V gust (km/h) · T temperature (°C) · RH humidity (%) · CAPE (J/kg) · φ latitude|P 降水量 (mm) · V 阵风 (km/h) · T 气温 (°C) · RH 相对湿度 (%) · CAPE (J/kg) · φ 纬度|P precipitación (mm) · V racha (km/h) · T temperatura (°C) · RH humedad (%) · CAPE (J/kg) · φ latitud|P précipitations (mm) · V rafale (km/h) · T température (°C) · RH humidité (%) · CAPE (J/kg) · φ latitude|P precipitazioni (mm) · V raffica (km/h) · T temperatura (°C) · RH umidità (%) · CAPE (J/kg) · φ latitudine|P 降水量 (mm) · V 瞬間風速 (km/h) · T 気温 (°C) · RH 湿度 (%) · CAPE (J/kg) · φ 緯度',
    forecastRuns: 'How the 17 inputs are built|17 项输入如何生成|Cómo se forman las 17 entradas|Calcul des 17 entrées|Calcolo dei 17 valori|17入力の計算方法',
    span: 'The first 12 hours use the newer GFS run and the next 12 use the earlier run. Differences compare both runs over the first 12 hours. The saved features do not include the hourly series.|前 12 小时采用较新的 GFS 预报，后 12 小时采用较早的预报。两次预报的差异只比较前 12 小时。已存特征不含逐小时序列。|Las primeras 12 h usan la pasada GFS más reciente y las 12 siguientes la anterior. Las diferencias comparan las primeras 12 h. No se guarda la serie horaria con las variables.|Les 12 premières heures utilisent la prévision GFS la plus récente, les 12 suivantes la précédente. Les écarts portent sur les 12 premières heures. Les variables enregistrées ne contiennent pas les séries horaires.|Le prime 12 ore usano il ciclo GFS più recente e le successive 12 il precedente. Si confrontano le prime 12 ore dei due cicli. Le variabili salvate non includono le serie orarie.|前半12時間には新しいGFS予報、後半12時間には前の予報を使います。差分は前半12時間で比較します。保存した特徴量に毎時の系列は含まれません。',
    rawNote: 'Physical values are recovered from stored features. L means ln(1 + value). A dash indicates no physical unit or an unavailable value.|物理量由已存特征还原。L 表示 ln(1 + 数值)。横线表示无物理单位或无数据。|Los valores físicos se recuperan de las variables guardadas. L significa ln(1 + valor). El guion indica que no hay unidad física o dato.|Valeurs physiques déduites des variables enregistrées. L signifie ln(1 + valeur). Un tiret indique une valeur sans unité physique ou indisponible.|Valori fisici ricavati dalle variabili salvate. L indica ln(1 + valore). Il trattino indica assenza di unità fisica o di dati.|物理量は保存済みの特徴量から復元。L は ln(1 + 値) を表します。横線は物理単位なし、または欠測です。',
    unitless: 'Unitless|无量纲|Sin unidad|Sans unité|Senza unità|無次元',
    weight: 'Weight|权重|Peso|Poids|Peso|重み',
    term: 'Contribution|贡献值|Aporte|Contribution|Contributo|寄与',
    bias: 'Intercept|截距|Intercepto|Constante|Intercetta|切片',
    score: 'Raw score|原始分值|Puntuación inicial|Score brut|Punteggio grezzo|素点',
    range: 'Supported range|支持范围|Rango válido|Plage valide|Intervallo valido|適用範囲',
    regression: 'Logistic regression|逻辑回归|Regresión logística|Régression logistique|Regressione logistica|ロジスティック回帰',
    tree: 'Tree|决策树|Árbol|Arbre|Albero|決定木',
    leaf: 'Leaf|叶节点|Hoja|Feuille|Foglia|葉',
    branch: 'Decision paths|判断路径|Rutas de decisión|Chemins de décision|Percorsi decisionali|分岐経路',
    baseEq: 'Each component converts its score to a probability. The original estimate is the mean of these probabilities.|各子模型将分值转换为概率。原模型估算取这些概率的平均值。|Cada componente convierte su puntuación en probabilidad. La estimación original es la media de esas probabilidades.|Chaque composante convertit son score en probabilité. La prévision initiale est la moyenne de ces probabilités.|Ogni componente converte il punteggio in probabilità. La stima iniziale è la media di queste probabilità.|各モデルのスコアを確率に変換します。元の推定値は各確率の平均です。',
    mixEq: 'The final estimate uses 20% of the original probability and 80% of the adjusted probability.|最终估算由 20% 的原始概率和 80% 的调整后概率构成。|La estimación final usa un 20 % de la probabilidad original y un 80 % de la ajustada.|Le résultat combine 20 % de la probabilité initiale et 80 % de la probabilité ajustée.|La stima finale combina il 20% della probabilità iniziale e l’80% della probabilità corretta.|最終推定値は元の確率の 20% と補正後の確率の 80% を足した値です。',
    weighted: 'Weighted inputs|加权输入|Entradas ponderadas|Entrées pondérées|Ingressi ponderati|重み付き入力',
    adjust: 'Adjusted probability|调整后概率|Probabilidad ajustada|Probabilité ajustée|Probabilità corretta|補正後の確率',
    step: 'Calculation steps|计算步骤|Pasos del cálculo|Étapes du calcul|Passaggi del calcolo|計算手順',
    rounded: 'Figures are rounded for display.|显示数值经过四舍五入。|Las cifras se muestran redondeadas.|Les valeurs affichées sont arrondies.|I valori mostrati sono arrotondati.|表示値は丸めています。',
    failed: 'This calculation cannot be verified with the available data.|现有数据不足以验证此次计算。|Los datos no permiten verificar el cálculo.|Les données ne permettent pas de vérifier le calcul.|I dati non bastano per verificare il calcolo.|利用可能なデータでは計算を検証できません。',
    ages: 'Retrieval times may differ. All forecast windows must match.|获取时间可以不同，预报时段必须一致。|Las horas de consulta pueden variar. Los periodos deben coincidir.|Les heures de collecte peuvent varier. Les périodes prévues doivent coïncider.|Gli orari di acquisizione possono differire. I periodi previsti devono coincidere.|取得時刻が違っても、予報期間は一致する必要があります。',
    season:'Seasonal index|季节指数|Índice estacional|Indice saisonnier|Indice stagionale|季節指数'
  };
  // Ordered like NDWeatherModel.features. Indices 13 and 14 are already dimensionless.
  const names = [
    '24 h precipitation|24 小时降水|Precipitación en 24 h|Précipitations sur 24 h|Precipitazioni in 24 h|24 時間降水量',
    'Peak gust|最大阵风|Racha máxima|Rafale maximale|Raffica massima|最大瞬間風速',
    'High temperature|最高气温|Temperatura máxima|Température maximale|Temperatura massima|最高気温',
    'Low temperature|最低气温|Temperatura mínima|Température minimale|Temperatura minima|最低気温',
    'Peak hourly precipitation|最大小时降水量|Máximo en 1 h|Maximum sur 1 h|Massimo in 1 h|最大 1 時間降水量',
    'Peak 6 h precipitation|最大 6 小时降水量|Máximo en 6 h|Maximum sur 6 h|Massimo in 6 h|最大 6 時間降水量',
    'Hours ≥ 0.1 mm|降水 ≥ 0.1 mm 的小时数|Horas ≥ 0,1 mm|Heures ≥ 0,1 mm|Ore ≥ 0,1 mm|降水量 0.1 mm 以上の時間',
    'Mean gust|平均阵风|Racha media|Rafale moyenne|Raffica media|平均突風',
    'Peak CAPE|最大对流有效位能|CAPE máxima|CAPE maximale|CAPE massima|最大 CAPE',
    'Mean humidity|平均相对湿度|Humedad media|Humidité moyenne|Umidità media|平均湿度',
    'Minimum humidity|最低相对湿度|Humedad mínima|Humidité minimale|Umidità minima|最低湿度',
    'Peak CAPE × gust|最大对流有效位能与阵风乘积|Máximo de CAPE × racha|Maximum CAPE × rafale|Massimo CAPE × raffica|CAPE × 突風の最大値',
    'Absolute latitude|纬度绝对值|Latitud absoluta|Latitude absolue|Latitudine assoluta|緯度の絶対値',
    phrases.season,
    'Run difference · log precipitation|两次预报的对数降水量差|Diferencia entre ciclos · precipitación log.|Écart entre cycles · précipitations log.|Scarto tra cicli · precipitazioni log.|予報間の対数降水量差',
    'Run difference · gust|两次预报阵风差|Diferencia entre ciclos · racha|Écart entre cycles · rafale|Scarto tra cicli · raffica|予報間の突風差',
    'Mean run difference · temperature|两次预报气温平均差|Diferencia media entre ciclos · temperatura|Écart moyen entre cycles · température|Scarto medio tra cicli · temperatura|予報間の平均気温差'
  ];
  const units = ['mm','km/h','°C','°C','mm','mm','h','km/h','J/kg','%','%','J/kg × km/h','°','','','km/h','°C'];
  const logs = new Set([0,4,5,8,11]);
  const toPhysical = (v,i) => !Number.isFinite(v) || !units[i] ? null : logs.has(i) ? Math.expm1(v) : i===3 ? -v : v;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const stamp = ms => Number.isFinite(ms) && Number.isFinite(+new Date(ms))
    ? new Date(ms).toISOString().slice(0,16).replace('T',' ') + ' UTC' : '—';
  const code = value => '<code>' + esc(value) + '</code>';
  const rows = values => '<dl>' + values.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
  const heading = value => '<h4>' + esc(value) + '</h4>';
  const note = value => '<p>' + esc(value) + '</p>';
  const details = (title, inner, opened=false) => '<details'+(opened?' open':'')+'><summary>'+esc(title)+'</summary><div class="mxi-content">'+inner+'</div></details>';
  const table = (head, body) => '<table><thead><tr>'+head.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+
    '</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map((v,i)=>i?'<td>'+esc(v)+'</td>':'<th scope="row">'+esc(v)+'</th>').join('')+'</tr>').join('')+'</tbody></table>';
  function render(host, {lang='en', trace:T, result, place, opts={}, node, level, mix, sim=false}) {
    const locale = Math.max(0, languages.indexOf(lang));
    const trans = s => s.split('|')[locale];
    const baseText = root.NDModelCopy(lang);
    const t = k => phrases[k] ? trans(phrases[k]) : baseText(k);
    const name = i => trans(names[i]);
    const format = (x, digits=5) => {
      if (!Number.isFinite(x)) return '—';
      if (x && Math.abs(x) < Math.pow(10,-digits)) return x.toExponential(2);
      return String(Number(x.toFixed(digits)));
    };
    const percent = x => Number.isFinite(x) ? x>0&&x<.0001?'<0.01%':x<1&&x>.9999?'>99.99%':format(100*x,2)+'%' : '—';
    const unit = (x,i) => Number.isFinite(x) ? format(x,2) + (units[i] ? ' '+units[i] : '') : '—';
    const label = id => root.NDWeatherFusion.labels[id] || id;
    const i = root.NDWeatherModel.keys.indexOf(T.key);
    const value = v => unit(v,i);
    const inputs = T.inputs || [];
    const calc = sim ? result.calculation : T.calculation;
    const parts = calc?.parts || [];
    const original = opts.noGfs ? null : T.original;
    const fusion = result.combined ? calc?.fusion : null;
    const extra = sim ? result.values : T.values;
    const cause = result.reason || T.reason;
    const reason = ['base','disabled','delay','off','unpaired'].includes(cause) ? t(cause) : t('failed');
    const source = T.source === 'example' ? t('sample') : t('live');
    const context = [sim?t('simulation'):'',source, place?.name].filter(Boolean).join(' · ');
    const times = [
      [t('window'),stamp(T.start)+' → '+stamp(T.start+86400000)],
      ['GFS · '+t('updated'),stamp(T.at)],
      [t('extra')+' · '+t('updated'),stamp(T.extraAt)]
    ];
    const pathData = [];
    function card(title, fact, detail) {
      return '<div class="mxi-top"><span>'+esc(context)+'</span><div><b>'+esc(title)+'</b><strong>'+
        esc(fact)+'</strong></div><small>'+esc(detail)+'</small></div>';
    }
    function summary() {
      const headline = t('target'+i);
      if (node==='gfs') return card('GFS · Open-Meteo',opts.noGfs?t('none'):value(T.gfs),t('inputsNote'));
      if (node==='original') return card(headline,percent(original),original==null?t('base'):t('baseNote'));
      if (node==='clock') return card(t('adjust'),fusion?percent(fusion.probability):reason,fusion?t('finalNote'):t('clockNote'));
      if (node==='extra') return card(t('extra'),inputs.filter(k=>Number.isFinite(extra?.[k])).length+
        ' / '+inputs.length,t('extraNote'));
      return card(headline,percent(result.value),result.combined?t('finalNote'):reason);
    }
    function providerList() {
      return table([t('source'),units[i],t('output')],inputs.map(k=>{
        const val=extra?.[k];
        const changed=sim && Number.isFinite(val) && val!==T.values?.[k];
        const excluded=opts.disabled?.includes(k);
        const status=excluded?t('unused'):!Number.isFinite(val)?t('none'):changed?t('changed'):
          result.combined ? t('used') : t('available');
        return [label(k),excluded?'—':format(val,3),status];
      }));
    }
    function featureTable() {
      if (opts.noGfs || !T.x) return note(t('base'));
      const data=names.map((_,j)=>{
        const x=T.x[j];
        const raw=toPhysical(x,j);
        const prefix=logs.has(j)?'L · ':'';
        return [name(j),units[j] ? unit(raw,j) : t('unitless'),prefix+format(x,5)];
      });
      return table([t('feature'),t('raw'),t('x')],data)+note(t('rawNote'));
    }
    function derivation() {
      if(opts.noGfs || !T.x)return '';
      const eq=[
        'ln(1 + Σ Pₕ)','max(Vₕ)','max(Tₕ)','−min(Tₕ)','ln(1 + max(Pₕ))',
        'ln(1 + max(Σ₆ₕ Pₕ))','Σ 1[Pₕ ≥ 0.1 mm]','Σ Vₕ / 24','ln(1 + max(CAPEₕ))',
        'Σ RHₕ / 24','min(RHₕ)','ln(1 + max(CAPEₕ × Vₕ))','|φ|',
        'cos((m − 7) × π / 6) × sign(φ)','|Δ ln(1 + Σ₁₂ₕ Pₕ)|','|Δ max₁₂ₕ(Vₕ)|','Σ₁₂ₕ |Δ Tₕ| / 12'
      ];
      const legend=t('variables');
      const month=new Date(T.start).getUTCMonth()+1;
      return details(t('forecastRuns'),note(t('span'))+note(legend)+
        code('|φ| · '+name(12)+' = '+unit(T.x[12],12)+'   m = '+month+' (UTC)')+
        eq.map((e,j)=>heading((j+1)+' · '+name(j))+code(e+' ≈ '+format(T.x[j],7))).join(''));
    }
    function baseStats() {
      const out = [[t('scored'),format(T.n)],[t('skill')+' · '+t('original'),percent(T.skill)]];
      if (mix?.results?.[T.key]?.released) {
        const group=mix.results[T.key];
        out.push([t('scored')+' · '+t('final'),format(group.n)],[t('skill')+' · '+t('final'),percent(group.skill)]);
      }
      const support=T.support;
      if (Array.isArray(support) && support.length===2) {
        const range = support.map(v=>toPhysical(v,i)).sort((a,b)=>a-b);
        out.push([t('range'),value(range[0])+' – '+value(range[1])]);
      }
      return rows(out);
    }
    function components() {
      return rows(parts.map(part=>[t(part.type==='linear'?'regression':'trees'),percent(part.probability)])
        .concat([[t('original'),percent(original)]]));
    }
    function outcome() {
      const output = [[t('original'),percent(original)]];
      if (fusion) output.push([t('adjust'),percent(fusion.probability)]);
      output.push([t(sim?'simResult':result.combined?'final':'fallback'),percent(result.value)]);
      return rows(output);
    }
    function overview() {
      if (node==='gfs') {
        return rows([0,1,2,3,9].map(j=>[name(j),opts.noGfs?'—':unit(toPhysical(T.x?.[j],j),j)]))+
          details(baseText('inputs',17),featureTable());
      }
      if (node==='extra') return providerList()+(!result.combined?note(reason):'');
      if (node==='clock') return (fusion?rows([[t('original'),percent(original)],[t('adjust'),percent(fusion.probability)]]):'')+
        rows(times)+note(t('clockNote'));
      if (node==='original') return components()+(parts.length>1?note(t('baseEq')):'');
      return outcome()+(fusion?note(t('mixEq')):'');
    }
    function technical() {
      const metadata = [['GFS · Open-Meteo',opts.noGfs?'—':value(T.gfs)]];
      if (Array.isArray(T.grid) && T.grid.length===2) {
        metadata.push([t('point'),T.grid.map(v=>format(v,4)+'°').join(', ')]);
      }
      let body = '';
      if (node==='clock') body+=rows(times)+note(t('ages'));
      if (node==='extra'||node==='final'||node==='clock') body+=providerList();
      if (node==='original'||node==='gfs') body+=rows(metadata)+featureTable();
      else body+=details(baseText('inputs',17),rows(metadata)+featureTable());
      if (node!=='clock') body+=details(t('window'),rows(times));
      body+=details(t('skill'),baseStats());
      return body;
    }

    // Show full-precision split values so a rounded equality never explains the wrong path.
    function decisions(trees) {
      const path = trees.map(tree=>{
        const id=pathData.push(tree)-1;
        return '<details data-tree="'+id+'"><summary>'+esc(t('tree')+' '+(tree.index+1)+' · '+
          t('term')+' '+format(tree.contribution,7))+'</summary></details>';
      }).join('');
      return details(t('branch')+' · '+trees.length,path);
    }
    function score(part) {
      const linear=part.type==='linear';
      const terms=linear?part.terms:part.trees;
      const sum=terms.reduce((s,r)=>s+r.contribution,0);
      const title=t(linear?'regression':'trees');
      const detail=linear?table([t('feature'),t('weight')+' × x',t('term')],terms.map(term=>[
        name(term.index),format(term.weight,7)+' × '+format(term.value,7),format(term.contribution,7)
      ])):decisions(part.trees);
      return heading(title+' · '+percent(part.probability))+
        code(t('score')+' ≈ '+format(part.bias,7)+' + ('+format(sum,7)+') = '+format(part.raw,7))+
        details(t('step')+' · '+terms.length,rows([[t('bias'),format(part.bias,7)]])+detail)+
        code('z ≈ '+format(part.slope,7)+' × ('+format(part.raw,7)+') + ('+format(part.offset,7)+') = '+format(part.z,7)+
          '\nσ(z) ≈ '+percent(part.probability));
    }
    function baseMath() {
      if (!parts.length || !Number.isFinite(original)) return note(t('base'));
      return parts.map(score).join('')+code('p₀ ≈ ('+parts.map(p=>format(p.probability,7)).join(' + ')+') / '+
        parts.length+' = '+percent(original));
    }
    function blendMath() {
      if (!fusion) return note(reason);
      const f=fusion;
      const transform=['ln((1 + P) / 26)','(V − 60) / 10','(T − 35) / 5','(−T − 10) / 5'][i];
      const data=f.terms.map(k=>{
        const eq=transform.replace(/[PVT]/,'('+format(k.value,6)+')');
        return details(label(k.provider)+' · '+value(k.value),code('x ≈ '+eq+' = '+format(k.transformed,7)+
          '\nw × x ≈ '+format(k.weight,7)+' × ('+format(k.transformed,7)+') = '+format(k.contribution,7)));
      }).join('');
      const sum=f.terms.reduce((a,k)=>a+k.contribution,0);
      return heading(t('weighted'))+code('x = '+transform)+data+
        heading(t('step'))+code('p₀ = '+format(original,7)+' ≈ '+percent(original)+'\np* = min(0.999999, max(0.000001, p₀))\nlogit(p*) = ln(p* / (1 − p*)) ≈ '+format(f.baseLogit,7)+
          '\n'+format(f.baseWeight,7)+' × ('+format(f.baseLogit,7)+') ≈ '+format(f.baseContribution,7))+
        code('z = b + a × logit(p*) + Σ wᵢ xᵢ\n≈ '+format(f.bias,7)+' + ('+format(f.baseContribution,7)+') + ('+
          format(sum,7)+') = '+format(f.z,7)+'\nσ(z) ≈ '+format(f.probability,7)+' ≈ '+percent(f.probability))+
        code('p ≈ 0.2 × '+format(original,7)+' + 0.8 × '+format(f.probability,7)+' = '+percent(f.combined));
    }
    function math() {
      if (node==='clock') return code('σ(z) = 1 / (1 + exp(−z))')+blendMath()+
        details(t('window'),rows(times)+code('Δt = 24 h · t₀ = tᵢ\n−60° ≤ φ ≤ 60°')+note(t('ages')))+note(t('rounded'));
      if (node==='gfs') return code('x = '+['ln(1 + Σ Pₕ)','max(Vₕ)','max(Tₕ)','−min(Tₕ)'][i]+
        ' ≈ '+(opts.noGfs?'—':format(T.x?.[i],8)))+derivation()+featureTable()+details(t('original'),baseMath());
      let out=code('σ(z) = 1 / (1 + exp(−z))');
      if (node==='original') out+=baseMath();
      else if (node==='extra') out+=blendMath();
      else out+=details(t('original')+' · '+percent(original),baseMath(), !fusion)+
        (fusion?blendMath():rows([[t('output'),percent(result.value)]]));
      return out+note(t('rounded'));
    }
    const body=level==='simple'?overview():level==='tech'?technical():math();
    host.innerHTML='<div class="mxi">'+summary()+body+
      '<div class="mxi-footer">'+esc(sim?t('untouched'):t('scope'))+'</div></div>';
    // Build paths on demand. Native <details> handles keyboard and touch.
    host.querySelectorAll('details[data-tree]').forEach(item=>{
      item.addEventListener('toggle', function reveal(){
        if (!item.open) return;
        item.removeEventListener('toggle',reveal);
        const tree=pathData[Number(item.dataset.tree)];
        const target=item.ownerDocument.createElement('div');
        target.className='mxi-content';
        target.innerHTML=tree.path.map(step=>code('#'+step.node+' · '+name(step.feature)+'\n'+step.value+
          (step.next===step.left?' ≤ ':' > ')+step.threshold+' → #'+step.next)).join('')+
          rows([[t('leaf')+' #'+tree.leaf,format(tree.contribution,8)]]);
        item.append(target);
      });
    });
  }
  const api={render};
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.NDModelInspector=api;
})(globalThis);
