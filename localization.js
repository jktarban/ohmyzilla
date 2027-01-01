"use strict";

// English keys are also the fallback. Columns follow the language order below.
const gameLanguages = ["en", "fr", "it", "de", "es", "tr", "pt", "ru", "zh", "ja", "ko"];
const gameTranslations = new Map(`
Back to city|Retour en ville|Torna in città|Zurück zur Stadt|Volver a la ciudad|Şehre dön|Voltar à cidade|В город|返回城市|街に戻る|도시로 돌아가기
Armored fists|Poings blindés|Pugni corazzati|Panzerfäuste|Puños blindados|Zırhlı yumruklar|Punhos blindados|Бронекулаки|装甲铁拳|装甲パンチ|강철 주먹
Radiant spines|Épines lumineuses|Spine luminose|Leuchtstacheln|Espinas brillantes|Parlak dikenler|Espinhos brilhantes|Сияющие шипы|发光背刺|光る背びれ|빛나는 등가시
Mega smash|Méga choc|Mega colpo|Mega-Schlag|Megagolpe|Mega darbe|Megagolpe|Мегаудар|超级重击|メガスマッシュ|메가 강타
Titan Tail|Queue de titan|Coda titanica|Titanenschwanz|Cola de titán|Titan kuyruğu|Cauda de titã|Хвост титана|泰坦巨尾|タイタンテール|타이탄 꼬리
Move|Bouge|Muoviti|Bewegen|Muévete|Hareket et|Mova-se|Двигайся|移动|移動|이동
Drag to move|Glisse pour bouger|Trascina per muoverti|Zum Bewegen ziehen|Arrastra para moverte|Hareket için sürükle|Arraste para mover|Веди пальцем|拖动移动|ドラッグで移動|드래그로 이동
Push into a wall|Avance contre un mur|Spingi contro il muro|Zur Wand laufen|Avanza hacia la pared|Duvara doğru ilerle|Avance contra a parede|Иди на стену|朝墙移动攀爬|壁に向かって進もう|벽 쪽으로 이동
Jump again to slam|Resaute pour écraser|Salta ancora per colpire|Nochmal springen zum Stampfen|Salta de nuevo para aplastar|Ezmek için tekrar zıpla|Pule de novo para esmagar|Прыгни ещё раз для удара|再跳一次猛砸|もう一度ジャンプで急降下|한 번 더 점프해 내리찍기
Jump and punch|Saute et frappe|Salta e colpisci|Springen und schlagen|Salta y golpea|Zıpla ve vur|Pule e soque|Прыгни и ударь|跳跃出拳|ジャンプしてパンチ|점프 후 펀치
Hold for a tail whip|Maintiens pour fouetter|Tieni premuto per la codata|Halten für Schwanzhieb|Mantén para dar un coletazo|Kuyruk için basılı tut|Segure para dar uma rabada|Зажми для удара хвостом|按住甩尾|長押しで尻尾攻撃|길게 눌러 꼬리치기
Smash the tank|Frappe la citerne|Colpisci la cisterna|Tank zerschlagen|Golpea la cisterna|Depoyu parçala|Quebre o tanque|Разбей цистерну|击破油罐|燃料タンクを壊そう|연료 탱크 부수기
Hit the object into a car|Projette l’objet sur une voiture|Lancia l’oggetto su un’auto|Objekt gegen Auto schlagen|Lanza el objeto a un auto|Cismi arabaya fırlat|Jogue o objeto num carro|Ударом запусти предмет в авто|把物体打向汽车|物を車に打ち込もう|물체를 쳐서 차에 맞히기
Steer into buildings|Fonce dans les immeubles|Punta agli edifici|In Gebäude lenken|Dirígete a los edificios|Binalara yönel|Mire nos prédios|Направляйся на здания|转向撞击大楼|建物に突っ込もう|건물 쪽으로 조종
Aim the beam|Vise avec le rayon|Mira col raggio|Strahl ausrichten|Apunta el rayo|Işını yönlendir|Mire o raio|Направь луч|瞄准光束|ビームを狙おう|광선 조준
Hit cars|Frappe les voitures|Colpisci le auto|Autos treffen|Golpea autos|Arabalara vur|Acerte os carros|Бей машины|攻击汽车|車を攻撃|자동차 치기
Dodge rockets|Évite les roquettes|Schiva i razzi|Raketen ausweichen|Esquiva cohetes|Roketlerden kaç|Desvie dos foguetes|Уклоняйся от ракет|躲开火箭|ロケットを避けよう|로켓을 피하세요
Get closer|Approche-toi|Avvicinati|Geh näher ran|Acércate|Yaklaş|Chegue mais perto|Подойди ближе|靠近目标|近づこう|더 가까이
Hold to smash|Maintiens pour frapper|Tieni premuto|Gedrückt halten|Mantén pulsado|Basılı tut|Segure para bater|Зажми для удара|按住攻击|長押しで攻撃|길게 눌러 공격
Smash a building|Détruis un immeuble|Abbatti un edificio|Zerstöre ein Haus|Derriba un edificio|Bir bina yık|Derrube um prédio|Снеси здание|摧毁一栋楼|ビルを壊す|건물 하나 파괴
+{0} damage|+{0} dégâts|+{0} danni|+{0} Schaden|+{0} daño|+{0} hasar|+{0} dano|+{0} урона|伤害 +{0}|威力 +{0}|피해 +{0}
+{0}% reach|+{0}% portée|+{0}% portata|+{0}% Radius|+{0}% alcance|+{0}% menzil|+{0}% alcance|+{0}% радиус|范围 +{0}%|範囲 +{0}%|범위 +{0}%
+{0}% charge|+{0}% charge|+{0}% carica|+{0}% Ladung|+{0}% carga|+{0}% şarj|+{0}% carga|+{0}% заряд|充能 +{0}%|充填 +{0}%|충전 +{0}%
Max level|Niv. max|Liv. max|Max. Stufe|Nivel máx.|En yüksek|Nível máx.|Макс. ур.|已满级|最大レベル|최고 레벨
Auto retry|Relance auto|Riprova auto|Auto-Neustart|Reintento auto|Oto tekrar|Reinício auto|Автоповтор|自动重试|自動リトライ|자동 재시도
POWER UP!|BONUS !|POTENZIAMENTO!|POWER-UP!|¡MEJORA!|GÜÇLENDİRME!|MELHORIA!|УСИЛЕНИЕ!|强化！|パワーアップ！|파워 업!
Power jab|Poing puissant|Pugno potente|Krafthieb|Puño potente|Güçlü yumruk|Soco forte|Мощный удар|重拳|強打|강펀치
Tail reach|Queue allongée|Coda lunga|Langer Schwanz|Cola larga|Uzun kuyruk|Cauda longa|Длинный хвост|长尾横扫|しっぽ拡大|꼬리 범위 증가
Faster super|Super rapide|Super veloce|Turbo-Super|Súper rápido|Hızlı süper|Super rápido|Быстрый супер|快速充能|必殺加速|필살기 가속
Move & Climb|Bouger & Grimper|Muoviti & Scala|Laufen & Klettern|Mover y Trepar|Hareket ve Tırman|Mover e Escalar|Движение и подъём|移动与攀爬|移動＆登る|이동 및 오르기
Bowl Over {0} Targets|Renverse {0} cibles|Travolgi {0} bersagli|Wirf {0} Ziele um|Derriba {0} objetivos|{0} hedefi devir|Derrube {0} alvos|Сбей {0} целей|撞倒{0}个目标|標的を{0}個なぎ倒せ|표적 {0}개 쓰러뜨리기
Flatten {0} in One Roll|Rase {0} bâtiments en une roulade|Radi al suolo {0} edifici in una rotolata|Walze {0} Gebäude in einer Rolle platt|Aplasta {0} edificios en una rodada|Tek yuvarlanışta {0} bina yık|Achate {0} prédios numa rolada|Снеси {0} зданий за один перекат|一次翻滚夷平{0}栋建筑|一度のローリングで建物を{0}棟つぶせ|한 번 굴러 건물 {0}개 무너뜨리기
Jump / Roof Stomp|Saut / Écraser toit|Salta / Schiaccia tetto|Sprung / Dach-Stampfer|Saltar / Aplastar techo|Zıpla / Çatı Ez|Pular / Esmagar teto|Прыжок / Удар по крыше|跳跃 / 踩塌屋顶|ジャンプ / 屋根踏み|점프 / 지붕 밟기
Jab / Tail Whip|Direct / Coup de queue|Jab / Colpo di coda|Jab / Schwanzhieb|Jab / Latigazo|Yumruk / Kuyruk Darbesi|Jab / Chicote de Cauda|Джеб / Удар хвостом|刺拳 / 甩尾|ジャブ / 尻尾攻撃|잽 / 꼬리 휘두르기
Super Move|Super attaque|Super mossa|Superattacke|Ataque especial|Süper Hamle|Golpe Especial|Суперприём|超级招式|必殺技|필살기
WHIP!|COUP DE QUEUE !|FRUSTATA!|SCHWANZHIEB!|¡LATIGAZO!|KUYRUK DARBESİ!|CHICOTADA!|УДАР ХВОСТОМ!|甩尾！|尻尾攻撃！|꼬리 휘두르기！
TAIL SLAM!|FRACAS DE QUEUE !|SCHIANTO DI CODA!|SCHWANZ-KNALL!|¡COLAZO SÍSMICO!|KUYRUK SARSINTISI!|CAUDA SÍSMICA!|ХВОСТОВОЙ УДАР!|旋尾重砸！|回転テールスラム！|회전 꼬리 강타！
Punch Layer|Frapper un étage|Colpisci piano|Etage einschlagen|Golpear piso|Katı Yumrukla|Socar andar|Удар по этажу|重拳击碎楼层|階をパンチ|층 펀치
Rotate Cam|Tourner caméra|Ruota camera|Kamera drehen|Girar cámara|Kamerayı Döndür|Girar câmera|Поворот камеры|旋转视角|カメラ回転|카메라 회전
SPACE|ESPACE|SPAZIO|LEERTASTE|ESPACIO|BOŞLUK|ESPAÇO|ПРОБЕЛ|空格|スペース|스페이스
CLICK|CLIC|CLIC|KLICK|CLIC|TIKLA|CLIQUE|КЛИК|点击|クリック|클릭
WAVE {0}|VAGUE {0}|ONDATA {0}|WELLE {0}|OLEADA {0}|DALGA {0}|ONDA {0}|ВОЛНА {0}|第 {0} 波|ウェーブ {0}|웨이브 {0}
COMBO x{0}|COMBO x{0}|COMBO x{0}|KOMBO x{0}|COMBO x{0}|KOMBO x{0}|COMBO x{0}|КОМБО x{0}|连击 x{0}|コンボ x{0}|콤보 x{0}
⚠️ WAVE {0} · {1}!|⚠️ VAGUE {0} · {1} !|⚠️ ONDATA {0} · {1}!|⚠️ WELLE {0} · {1}!|⚠️ ¡OLEADA {0} · {1}!|⚠️ DALGA {0} · {1}!|⚠️ ONDA {0} · {1}!|⚠️ ВОЛНА {0} · {1}!|⚠️ 第 {0} 波 · {1}！|⚠️ ウェーブ {0}・{1}！|⚠️ 웨이브 {0} · {1}!
💥 ZILLA K.O.! RESPAWNING...|💥 ZILLA K.O. ! RETOUR...|💥 ZILLA K.O.! RITORNO...|💥 ZILLA K.O.! NEUSTART...|💥 ¡ZILLA K.O.! VOLVIENDO...|💥 ZILLA K.O.! DÖNÜYOR...|💥 ZILLA K.O.! VOLTANDO...|💥 ЗИЛЛА В НОКАУТЕ! ВОЗРОЖДЕНИЕ...|💥 哥斯拉倒下！正在复活...|💥 ジラK.O.！復活中...|💥 질라 K.O.! 부활 중...
CHOPPER|HÉLICO|ELICOTTERO|HUBSCHRAUBER|HELICÓPTERO|HELİKOPTER|HELICÓPTERO|ВЕРТОЛЁТ|直升机|ヘリコプター|헬리콥터
SCOUT DRONE|DRONE ÉCLAIREUR|DRONE SPIA|SPÄHDROHNE|DRON EXPLORADOR|GÖZCÜ DRON|DRONE BATEDOR|ДРОН-РАЗВЕДЧИК|侦察无人机|偵察ドローン|정찰 드론
MINI TANK|MINI CHAR|MINI CARRO|MINI-PANZER|MINI TANQUE|MİNİ TANK|MINI TANQUE|МИНИ-ТАНК|迷你坦克|ミニタンク|미니 탱크
MEGA CRAB|MÉGA CRABE|MEGA GRANCHIO|MEGA-KRABBE|MEGA CANGREJO|MEGA YENGEÇ|MEGA CARANGUEJO|МЕГА-КРАБ|巨型机械蟹|メガクラブ|메가 크랩
RIVAL KAIJU|KAIJU RIVAL|KAIJU RIVALE|RIVALEN-KAIJU|KAIJU RIVAL|RAKİP KAİJU|KAIJU RIVAL|ВРАЖДЕБНЫЙ КАЙДЗЮ|敌对怪兽|ライバル怪獣|라이벌 괴수
STRIKE JET|JET D'ASSAUT|JET D'ATTACCO|KAMPFJET|JET DE ATAQUE|SALDIRI JETİ|JATO DE ATAQUE|ШТУРМОВИК|攻击喷气机|戦闘ジェット|전투 제트기
LASER VAN|FOURGON LASER|FURGONE LASER|LASER-TRUCK|FURGÓN LÁSER|LAZER KAMYON|VAN LASER|ЛАЗЕРНЫЙ ФУРГОН|激光战车|レーザーバン|레이저 밴
MEGA SPIDER|MÉGA ARAIGNÉE|MEGA RAGNO|MEGA-SPINNE|MEGA ARAÑA|MEGA ÖRÜMCEK|MEGA ARANHA|МЕГА-ПАУК|巨型机械蛛|メガスパイダー|메가 스파이더
ALIEN UFO|OVNI ALIEN|UFO ALIENO|ALIEN-UFO|OVNI ALIEN|UZAYLI UFO|OVNI ALIEN|НЛО|外星飞碟|エイリアンUFO|외계 UFO
MECHA ZILLA|MÉCHA ZILLA|MECHA ZILLA|MECHA-ZILLA|MECA ZILLA|MEKA ZİLLA|MECA ZILLA|МЕХА-ЗИЛЛА|机械哥斯拉|メカジラ|메카 질라
SMASH!|ÉCRASÉ !|DISTRUTTO!|KRACH!|¡APLASTADO!|EZİLDİ!|ESMAGADO!|КРУШИ!|砸碎！|スマッシュ！|스매시!
CRUNCH!|CRAC !|CRAC!|KNIRSCH!|¡CRAC!|ÇATIR!|CRAC!|ХРУСТ!|粉碎！|クランチ！|와작!
POW!|PAF !|POW!|ZACK!|¡ZAS!|GÜM!|PÁ!|БАЦ!|砰！|バシッ！|퍽!
BAM!|BAM !|BAM!|BUMM!|¡BAM!|BAM!|BAM!|БАМ!|轰！|ドカン！|쾅!
WHAM!|VLAM !|SBAM!|WUMMS!|¡PLAF!|ÇAT!|POW!|ХРЯСЬ!|重击！|ズドン！|콱!
BOOM!|BOUM !|BOOM!|BUMM!|¡BUM!|BUM!|BUM!|БУМ!|轰隆！|ボーン！|붐!
STOMP!|ÉCRASÉ !|SCHIACCIATO!|STAMPF!|¡PISOTÓN!|EZ!|PISÃO!|ТОП!|践踏！|ストンプ！|쿵!
KABOOM!|KABOUM !|KABOOM!|KABUMM!|¡KABUM!|KABUM!|CABUM!|КАБУМ!|大爆炸！|カブーン！|카붐!
CRUSH!|BROYÉ !|FRANTUMATO!|ZERSCHMETTERT!|¡TRITURADO!|PARÇALA!|ESMAGAR!|РАЗДАВЛЕНО!|碾碎！|クラッシュ！|박살!
KER-SLAM!|BOUM-CRAC !|SBAM!|KRACH-BUMM!|¡PLAF!|GÜMBÜR!|ESTRONDOSO!|БАБАХ!|猛砸！|ドゴーン！|우당탕!
MEGA STOMP!|MÉGA ÉCRASEMENT !|MEGA SCHIACCIATA!|MEGA-STAMPFER!|¡MEGA PISOTÓN!|MEGA EZME!|MEGA PISÃO!|МЕГА-УДАР!|超级践踏！|メガストンプ！|메가 스톰프!
FLATTENED!|APLATI !|RASO AL SUOLO!|PLATTGEMACHT!|¡DEMOLIDO!|YERLE BİR!|ARRASADO!|СНЕСЕНО!|夷为平地！|完全破壊！|완파!
TIMBER!|ARBRE À TERRE !|GIÙ!|BAUM FÄLLT!|¡ÁRBOL VA!|DEVİR!|MADEIRA!|ВАЛИСЬ!|树倒啦！|バキッ！|우지끈!
SNAP!|CRAC !|SPEZZATO!|KNACK!|¡CRAC!|ÇAT!|QUEBROU!|ХРУСТЬ!|折断！|ポキッ！|뚝!
BRIDGE DOWN!|PONT DÉTRUIT !|PONTE CROLLATO!|BRÜCKE WEG!|¡PUENTE ABAJO!|KÖPRÜ YIKILDI!|PONTE CAÍDA!|МОСТ РУХНУЛ!|大桥坍塌！|橋崩壊！|다리 붕괴!
SPLASH!|PLOUF !|SPLASH!|PLATSCH!|¡SPLASH!|ŞAP!|SPLASH!|ПЛЮХ!|水花四溅！|バシャッ！|첨벙!
CRASH!|CRASH !|SCHIANTO!|KRACH!|¡CRASH!|ÇARP!|CRASH!|ГРОХОТ!|撞毁！|ガシャン！|와장창!
ZAP!|ZAP !|ZAP!|ZAPP!|¡ZAS!|ZAP!|ZAP!|ДЗЫНЬ!|滋啦！|ビリッ！|찌릿!
CRUSHED!|ÉCRASÉ !|SCHIACCIATO!|ZERQUETSCHT!|¡APLASTADO!|EZİLDİ!|ESMAGADO!|РАЗДАВЛЕН!|压扁！|粉砕！|압살!
K.O.!|K.O. !|K.O.!|K.O.!|¡K.O.!|K.O.!|K.O.!|НОКАУТ!|击倒！|K.O.！|K.O.!
+{0} HP ❤️|+{0} PV ❤️|+{0} PS ❤️|+{0} LP ❤️|+{0} PS ❤️|+{0} CAN ❤️|+{0} HP ❤️|+{0} ОЗ ❤️|+{0} 生命 ❤️|+{0} HP ❤️|+{0} HP ❤️
+{0} MEGA HP!|+{0} MÉGA PV !|+{0} MEGA PS!|+{0} MEGA-LP!|¡+{0} MEGA PS!|+{0} MEGA CAN!|+{0} MEGA HP!|+{0} МЕГА ОЗ!|+{0} 超级生命！|+{0} メガHP！|+{0} 메가 HP!
Destruction Score|Score de destruction|Punteggio distruzione|Zerstörungspunkte|Puntuación de destrucción|Yıkım Puanı|Pontuação de destruição|Очки разрушения|破坏得分|破壊スコア|파괴 점수
Buildings Flattened|Immeubles rasés|Edifici rasi al suolo|Gebäude zerstört|Edificios demolidos|Yıkılan Binalar|Prédios demolidos|Снесено зданий|摧毁建筑|破壊した建物|파괴한 건물
Destruction Threshold|Seuil de destruction|Soglia distruzione|Zerstörungsschwelle|Umbral de destrucción|Yıkım Eşiği|Limite de destruição|Шкала разрушения|破坏阈值|破壊ゲージ|파괴 게이지
Zilla Health|Santé de Zilla|Salute di Zilla|Zillas Gesundheit|Salud de Zilla|Zilla Canı|Vida do Zilla|Здоровье Зиллы|哥斯拉生命值|ジラの体力|질라 체력
Touch Controls|Commandes tactiles|Comandi touch|Touch-Steuerung|Controles táctiles|Dokunmatik Kontroller|Controles de toque|Сенсорное управление|触控操作|タッチ操作|터치 조작
Punch|Frapper|Pugno|Schlagen|Golpear|Yumruk|Socar|Удар|出拳|パンチ|펀치
Jump|Sauter|Salta|Springen|Saltar|Zıpla|Pular|Прыжок|跳跃|ジャンプ|점프
GAME OVER!|FIN DE PARTIE !|GAME OVER!|GAME OVER!|¡FIN DEL JUEGO!|OYUN BİTTİ!|FIM DE JOGO!|ИГРА ОКОНЧЕНА!|游戏结束！|ゲームオーバー！|게임 오버!
SCORE|SCORE|PUNTEGGIO|PUNKTE|PUNTOS|PUAN|PONTOS|СЧЁТ|得分|スコア|점수
BUILDINGS|IMMEUBLES|EDIFICI|GEBÄUDE|EDIFICIOS|BİNALAR|PRÉDIOS|ЗДАНИЯ|建筑|建物|건물
WAVE|VAGUE|ONDATA|WELLE|OLEADA|DALGA|ONDA|ВОЛНА|波次|ウェーブ|웨이브
BEST|RECORD|RECORD|BESTWERT|RÉCORD|EN İYİ|RECORDE|РЕКОРД|最高分|ベスト|최고 기록
RETRY|REJOUER|RIPROVA|NOCHMAL|REINTENTAR|TEKRAR OYNA|JOGAR DE NOVO|ЕЩЁ РАЗ|重试|リトライ|다시 하기
Pause|Pause|Pausa|Pause|Pausa|Duraklat|Pausar|Пауза|暂停|一時停止|일시정지
PAUSED|EN PAUSE|IN PAUSA|PAUSIERT|EN PAUSA|DURAKLATILDI|PAUSADO|ПАУЗА|已暂停|一時停止中|일시정지
RESUME|REPRENDRE|RIPRENDI|WEITER|REANUDAR|DEVAM ET|RETOMAR|ПРОДОЛЖИТЬ|继续|再開|계속하기
RESTART|RECOMMENCER|RICOMINCIA|NEUSTART|REINICIAR|YENİDEN BAŞLA|REINICIAR|ЗАНОВО|重新开始|リスタート|다시 시작
Atomic Breath|Souffle atomique|Soffio atomico|Atom-Atem|Aliento atómico|Atomik Nefes|Bafo atômico|Атомное дыхание|原子吐息|アトミックブレス|원자 브레스
SUPER|SUPER|SUPER|SUPER|SÚPER|SÜPER|SUPER|СУПЕР|大招|スーパー|슈퍼
READY!|PRÊT !|PRONTO!|BEREIT!|¡LISTO!|HAZIR!|PRONTO!|ГОТОВО!|就绪！|準備OK！|준비 완료!
FEVER x{0}|FIÈVRE x{0}|FEBBRE x{0}|FIEBER x{0}|¡FIEBRE x{0}!|ATEŞ x{0}|FEBRE x{0}|ЖАР x{0}|狂热 x{0}|フィーバー x{0}|피버 x{0}
SKATEBOARD|SKATEBOARD|SKATEBOARD|SKATEBOARD|PATINETA|KAYKAY|SKATE|СКЕЙТБОРД|滑板|スケボー|스케이트보드
JETPACK|JETPACK|JETPACK|JETPACK|JETPACK|JETPACK|JETPACK|РАНЕЦ|喷气背包|ジェットパック|제트팩
MEGA POGO|MÉGA POGO|MEGA POGO|MEGA-POGO|MEGA POGO|MEGA POGO|MEGA POGO|МЕГА-ПОГО|超级跳跳杆|メガポゴ|메가 포고
Throw enemy|Lance l’ennemi|Lancia il nemico|Gegner werfen|Lanza al enemigo|Düşmanı fırlat|Arremesse o inimigo|Брось врага|投掷敌人|敵を投げろ|적 던지기
BULLDOZER|BULLDOZER|BULLDOZER|BULLDOZER|BULDOZER|BULDOZER|TRATOR|БУЛЬДОЗЕР|推土机|ブルドーザー|불도저
MINIBOSS|MINI-BOSS|MINIBOSS|MINIBOSS|MINIJEFE|MİNİ PATRON|MINICHEFE|МИНИ-БОСС|小头目|中ボス|미니보스
STORM HYDRA|HYDRE D'ORAGE|IDRA TEMPESTA|STURM-HYDRA|HIDRA TORMENTA|FIRTINA HİDRA|HIDRA TEMPESTADE|ГРОЗОВАЯ ГИДРА|风暴九头龙|ストームヒドラ|스톰 히드라
MAGMA WYVERN|WIVERN MAGMA|VIVERNA MAGMA|MAGMA-WYVERN|GUIVERNO MAGMA|MAGMA EJDERİ|WYVERN MAGMA|МАГМА-ВИВЕРНА|熔岩飞龙|マグマワイバーン|마그마 와이번
TUSK COLOSSUS|COLOSSE DÉFENSE|COLOSSO ZANNA|STOSSZAHN-KOLOSS|COLOSO COLMILLO|DİŞ DEVİ|COLOSSO PRESA|БИВНЕВЫЙ КОЛОСС|巨牙巨兽|タスクコロッサス|터스크 콜로서스
ABYSS STALKER|TRAQUEUR ABYSSE|PREDATORE ABISSO|ABGRUND-JÄGER|ACECHADOR ABISAL|DERİN AVCI|CAÇADOR ABISSAL|ЛОВЕЦ БЕЗДНЫ|深渊潜行者|アビスストーカー|어비스 스토커
CRAG TITAN|TITAN ROCHEUX|TITANO ROCCIA|FELS-TITAN|TITÁN RISCO|KAYA TİTANI|TITÃ ROCHOSO|СКАЛЬНЫЙ ТИТАН|巨岩泰坦|クラッグタイタン|크래그 타이탄
SOLAR MOTH|PAPILLON SOLAIRE|FALENA SOLARE|SONNEN-MOTTE|POLILLA SOLAR|GÜNEŞ GÜVESİ|MARIPOSA SOLAR|СОЛНЕЧНЫЙ МОТЫЛЁК|太阳巨蛾|ソーラーモス|솔라 모스
MEGA BOSS|MÉGA BOSS|MEGA BOSS|MEGA-BOSS|MEGA JEFE|MEGA BOSS|MEGA CHEFE|МЕГА-БОСС|巨型首领|メガボス|메가 보스
MEGA BOOM!|MÉGA BOUM !|MEGA BOOM!|MEGA-BUMM!|¡MEGA BUM!|MEGA BUM!|MEGA CABUM!|МЕГА-БУМ!|超级大爆炸！|メガボーン！|메가 붐!
RADICAL!|RADICAL !|MITICO!|KRASS!|¡BRUTAL!|SÜPER!|RADICAL!|КРУТО!|太酷了！|クール！|최고야!
ATOMIC BLAST!|SOUFFLE ATOMIQUE !|SOFFIO ATOMICO!|ATOM-STRAHL!|¡RAYO ATÓMICO!|ATOMİK PATLAMA!|RAIO ATÔMICO!|АТОМНЫЙ ЛУЧ!|原子吐息！|アトミックブレス！|원자 브레스!
ZILLA ROLL!|ROULADE DE ZILLA !|ROTOLATA DI ZILLA!|ZILLA-ROLLE!|¡RODILLO ZILLA!|ZILLA YUVARLANIYOR!|ROLADA DO ZILLA!|КУВЫРОК ЗИЛЛЫ!|吉拉翻滚！|ジラローリング！|질라 구르기!
BOSS K.O.!|BOSS K.O. !|BOSS K.O.!|BOSS K.O.!|¡JEFE K.O.!|BOSS K.O.!|CHEFE K.O.!|БОСС ПОВЕРЖЕН!|首领击破！|ボス撃破！|보스 격파!
MISSION CLEAR!|MISSION RÉUSSIE !|MISSIONE COMPLETATA!|MISSION ERFÜLLT!|¡MISIÓN CUMPLIDA!|GÖREV TAMAM!|MISSÃO CONCLUÍDA!|МИССИЯ ВЫПОЛНЕНА!|任务完成！|ミッション達成！|미션 완료!
Explode {0} Cars|Explose {0} voitures|Fai esplodere {0} auto|Sprenge {0} Autos|Explota {0} autos|{0} araba patlat|Exploda {0} carros|Взорви {0} машин|炸毁 {0} 辆汽车|車を{0}台爆破|자동차 {0}대 폭파
Smash anything|Casse tout|Spacca tutto|Mach alles platt|Destruye todo|Her şeyi yık|Destrua tudo|Круши всё|尽情破坏|なんでも壊せ|뭐든 부숴라
Flatten {0} Buildings|Rase {0} immeubles|Radi al suolo {0} edifici|Zerstöre {0} Gebäude|Demuele {0} edificios|{0} bina yık|Arrase {0} prédios|Снеси {0} зданий|夷平 {0} 栋建筑|建物を{0}棟破壊|건물 {0}채 완파
K.O. {0} Enemies|Élimine {0} ennemis|Metti K.O. {0} nemici|Besiege {0} Gegner|Derrota a {0} enemigos|{0} düşman yen|Derrote {0} inimigos|Победи {0} врагов|击倒 {0} 个敌人|敵を{0}体撃破|적 {0}명 격파
Detonate {0} Fuel Tanks|Fais sauter {0} citernes|Fai esplodere {0} cisterne|Sprenge {0} Tanks|Detona {0} tanques|{0} yakıt tankı patlat|Detone {0} tanques|Взорви {0} цистерн|引爆 {0} 个油罐|燃料タンクを{0}個爆破|연료 탱크 {0}개 폭파
Smash {0} Landmarks|Écrase {0} lieux|Distruggi {0} locali|Zerstöre {0} Läden|Destruye {0} locales|{0} mekan yık|Destrua {0} pontos|Разрушь {0} объектов|摧毁 {0} 座地标|名所を{0}個破壊|랜드마크 {0}개 파괴
`.trim().split("\n").map((line) => {
  const row = line.split("|");
  return [row[0], row];
}));

const gameLanguage = (() => {
  const local = location.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const override = local ? new URLSearchParams(location.search).get("lang") : null;
  let platformLanguage;
  try { platformLanguage = window.PokiSDK?.getLanguage?.(); } catch { /* Use the browser locale. */ }
  const language = (override || platformLanguage || navigator.language || "en").toLowerCase().split(/[-_]/)[0];
  return gameLanguages.includes(language) ? language : "en";
})();

function tr(key, ...values) {
  const translated = gameTranslations.get(key)?.[gameLanguages.indexOf(gameLanguage)] || key;
  return translated.replace(/\{(\d+)\}/g, (_, index) => values[index] ?? "");
}

document.documentElement.lang = gameLanguage;

for (const node of document.querySelectorAll("[data-localize]")) {
  const attribute = node.dataset.localize;
  if (attribute) node.setAttribute(attribute, tr(node.getAttribute(attribute)));
  else node.textContent = tr(node.textContent);
}

window.tr = tr;
window.gameLanguage = gameLanguage;
window.gameLanguages = gameLanguages;
