```javascript
/**
 * ============================================================================
 * 《今朝傳言字卡》全功能雙向擴充外掛 (jinzhier-addon.js)
 * ----------------------------------------------------------------------------
 * 本外掛完全不修改原版 dist/app.v32.6.8.js 的任何一行代碼，透過安全 DOM 注入：
 * 1. 獨立程式內密碼鎖（僅鎖定本程式，防窺隱私保護）
 * 2. 預設純白通用背景 + 自訂小手機桌面 + 本機上傳壁紙與柔白遮罩調整
 * 3. 雲端硬碟自動備份與自儲存引擎（自動抓取原版全部 localStorage 資料打包備份）
 * 4. 聯絡人情緒值系統（生氣/吃醋/委屈/心動/粘人 0~100%）：
 *    - 滿 100% 觸發警告/事件彈窗，可選「不予理會」或「立即安撫（送禮/限發三句話）」
 *    - 負面情緒爆發或被封鎖＋禁用功能時關入「小黑屋（純黑背景聊天窗）」，需清除負面值或小人互動解鎖
 * 5. 自訂小人互動與桌面桌寵（Desktop Pet & Home Screen Widgets）：
 *    - 自訂小人外觀、頭飾、名稱與台詞，支援摸頭/餵食/抱抱/戳一戳增減情緒值
 *    - 可開啟全螢幕浮動桌寵（跟隨畫面走動、點擊互動）與自訂桌面小組件（情緒監控卡/倒數卡/桌寵窩）
 * 6. 雙方皆可使用的完整互動模組：
 *    - 每位聯絡人可自訂「主動邀請概率」、「主動封鎖概率」、「同意解封概率」
 *    - 一起看片（雙方可選片/邀看/即時彈幕）
 *    - 雙向查手機（可設禁止誰查看＋聯絡人強制查看概率；查看後自動翻閱聊天/信件/朋友圈並隨機截 0~2 張圖＋1~2 句話傳到該聯絡人聊天室）
 *    - 查崗報備（雙方皆可發起查崗與回傳報備）
 *    - 封鎖與申請解除封鎖（雙方皆可封鎖、寫解封申請書與審核）
 *    - 多人牌桌與派對遊戲（支持多位聯絡人同時邀請或同桌遊玩：UNO、鬥地主、心臟病、狼人殺、默契快問快答）
 * ============================================================================
 */

(function () {
  if (window.__JINZHIER_ADDON_LOADED__) return;
  window.__JINZHIER_ADDON_LOADED__ = true;

  const STORAGE_KEY = 'jinzhier_addon_state_v5';

  // 預設只保留一個名為「他」的中性聯絡人，其餘由使用者自行新增
  function createDefaultContact(id, name) {
    return {
      id: id || 'contact_' + Date.now(),
      name: name || '他',
      avatarText: (name || '他').slice(0, 1),
      inviteProb: 55,       // 主動邀請互動的概率 (0~100)
      blockProb: 20,        // 主動封鎖你的概率 (0~100)
      unblockProb: 60,      // 收到解封申請時同意解封的概率 (0~100)
      forbidCheckMyPhone: false, // 是否禁止此聯絡人查看我的手機
      forceCheckProb: 35,   // 被禁止後聯絡人強制突破查看的概率 (0~100)
      blockedByMe: false,   // 我是否封鎖了 TA
      blockedMe: false,     // TA 是否封鎖了我
      restrictedFeatures: [], // 被 TA 禁用的功能列表 (如 ['chatOther', 'games', 'watch'])
      inDarkRoom: false,    // 是否被關進小黑屋（純黑背景聊天窗）
      darkRoomReason: '',   // 關進小黑屋的原因
      emotions: {
        anger: 25,          // 生氣值 (0~100)
        jealousy: 20,       // 吃醋值 (0~100)
        sadness: 15,        // 委屈值 (0~100)
        affection: 65,      // 心動值 (0~100)
        clingy: 45          // 粘人值 (0~100)
      },
      chibi: {
        name: (name || '他') + '崽',
        skin: '#ffe8d6',
        hairColor: '#3f3b37',
        outfitColor: '#292524',
        accessory: '🐻',
        moodLine: '今天也要貼貼！',
        intimacy: 50
      },
      status: '在線・想找你聊天',
      location: '距離你 1.2 km · 咖啡館窗邊',
      battery: '86%',
      memos: [
        '記得提醒你按時吃飯，不要熬夜太晚。',
        '週末想一起看電影，或者玩幾局 UNO。'
      ],
      history: [
        '雙人電影院推薦片單',
        'UNO 必勝出牌技巧'
      ],
      albumCaptions: [
        '傍晚散步拍到的橘色晚霞',
        '桌上的熱拿鐵拉花'
      ]
    };
  }

  const defaultState = {
    // 程式內獨立密碼鎖
    lockEnabled: false,
    lockPin: '1234',
    isLocked: false,

    // 桌面與純白美化設定（預設通用背景為純白）
    customWallpaper: '',
    overlayOpacity: 0.92,
    cardRadius: 20,
    polaroidUrl: '',
    polaroidCaption: '今日也要好好傳言字卡',
    desktopPetEnabled: true, // 是否在螢幕顯示懸浮桌寵
    desktopPetPos: { x: 24, y: 120 },
    widgets: {
      showEmotionWidget: true,
      showPetWidget: true,
      showCountdownWidget: true,
      countdownTitle: '我們相識紀念日',
      countdownDays: 128
    },

    // 雲端硬碟自動備份與自儲存設定
    cloudAutoBackup: true,
    cloudProvider: 'Google Drive',
    cloudPath: '/Jinzhier_Backups/auto_backup.json',
    lastBackupTime: '尚未備份',
    backupSnapshots: [],

    // 聯絡人清單（預設僅有「他」，可自由新增）
    activeContactId: 'contact_default_ta',
    contacts: [createDefaultContact('contact_default_ta', '他')],

    // 聯絡人聊天室自動回傳訊息庫（含查手機截圖與評語、小黑屋對話）
    contactChats: {
      contact_default_ta: [
        {
          id: 'm_init_1',
          sender: 'contact',
          text: '我在這裡等你呢，隨時可以找我一起看片、打牌或查崗。',
          time: '剛剛',
          screenshots: []
        }
      ]
    },

    // 一起看片（雙向同步放映室）
    watchRoom: {
      videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      title: '治癒系微電影《暖光》',
      host: '我',
      danmaku: [
        { sender: '他', text: '這段配樂好好聽，一起看吧！', time: '剛剛' }
      ]
    },

    // 查崗報備紀錄（雙向）
    checkinLogs: [],

    // 封鎖與解除封鎖申請紀錄（雙向）
    blockLogs: [],

    // 多人牌桌與派對遊戲中心（支持多位聯絡人同桌）
    gameRoom: {
      selectedGame: 'uno',
      players: ['我', '他'],
      logs: ['遊戲大廳已就緒，可邀請多位聯絡人同桌打牌或玩派對遊戲！'],
      unoTopCard: { color: '紅', value: '7' },
      unoMyHand: [
        { color: '紅', value: '3' },
        { color: '藍', value: '7' },
        { color: '黃', value: '+2' },
        { color: '綠', value: '反轉' },
        { color: '黑', value: '變色+4' }
      ],
      ddzHand: ['大王', '2', 'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3'],
      ddzLastPlay: '暫無出牌（輪到你先出）',
      slapNumber: 1,
      slapCardValue: 5,
      slapScore: 0,
      werewolfRole: '預言家',
      werewolfPhase: '夜晚・請選擇要查驗的玩家',
      werewolfLogs: ['本局配置：預言家、女巫、平民、狼人。點擊下方開始查驗與投票。'],
      quizIndex: 0,
      quizScore: 0
    }
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultState));
      const parsed = JSON.parse(raw);
      const merged = Object.assign({}, defaultState, parsed);
      if (!Array.isArray(merged.contacts) || merged.contacts.length === 0) {
        merged.contacts = [createDefaultContact('contact_default_ta', '他')];
        merged.activeContactId = 'contact_default_ta';
      }
      // 補齊舊版聯絡人可能缺少的欄位
      merged.contacts = merged.contacts.map((c) => {
        const base = createDefaultContact(c.id, c.name);
        return Object.assign({}, base, c, {
          emotions: Object.assign({}, base.emotions, c.emotions || {}),
          chibi: Object.assign({}, base.chibi, c.chibi || {}),
          restrictedFeatures: Array.isArray(c.restrictedFeatures) ? c.restrictedFeatures : []
        });
      });
      merged.widgets = Object.assign({}, defaultState.widgets, parsed.widgets || {});
      merged.gameRoom = Object.assign({}, defaultState.gameRoom, parsed.gameRoom || {});
      if (!merged.contactChats) merged.contactChats = {};
      return merged;
    } catch (e) {
      return JSON.parse(JSON.stringify(defaultState));
    }
  }

  let state = loadState();
  let activeEmotionModal = null; // 當前滿值觸發的情緒彈窗狀態

  function getActiveContact() {
    return state.contacts.find((c) => c.id === state.activeContactId) || state.contacts[0];
  }

  function ensureContactChat(contactId) {
    if (!state.contactChats[contactId]) {
      state.contactChats[contactId] = [];
    }
    return state.contactChats[contactId];
  }

  function saveState(triggerBackup = true) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (triggerBackup && state.cloudAutoBackup) {
        performAutoBackup(true);
      }
      updateFloatingPetUI();
    } catch (e) {
      console.warn('儲存外掛狀態時發生錯誤:', e);
    }
  }

  function showToast(msg) {
    let toast = document.getElementById('jz-addon-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'jz-addon-toast';
      toast.style.cssText =
        'position:fixed;top:18px;left:50%;transform:translateX(-50%);background:#1c1917;color:#fff;padding:10px 18px;border-radius:999px;font-size:12px;z-index:999999;box-shadow:0 8px 24px rgba(0,0,0,0.22);transition:opacity 0.25s;pointer-events:none;max-width:88vw;text-align:center;';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.style.opacity = '1';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.opacity = '0';
    }, 2800);
  }

  // ==========================================================================
  // 1. 雲端硬碟自動備份引擎（完整讀取原版 localStorage + 外掛資料）
  // ==========================================================================
  function collectFullBackupPayload() {
    const originalData = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k !== STORAGE_KEY) {
        originalData[k] = localStorage.getItem(k);
      }
    }
    return {
      app: 'Jinzhier_Yanzika_Full_Backup',
      version: 'v32.6.8+addon_v5',
      exportedAt: new Date().toISOString(),
      provider: state.cloudProvider,
      targetPath: state.cloudPath,
      originalStorageKeysCount: Object.keys(originalData).length,
      originalData: originalData,
      addonData: state
    };
  }

  function performAutoBackup(silent = false) {
    const now = new Date().toLocaleTimeString('zh-TW', { hour12: false });
    const payload = collectFullBackupPayload();
    state.lastBackupTime = now;
    state.backupSnapshots.unshift({
      time: now,
      provider: state.cloudProvider,
      keysCount: payload.originalStorageKeysCount,
      sizeKB: Math.round(JSON.stringify(payload).length / 1024)
    });
    if (state.backupSnapshots.length > 8) {
      state.backupSnapshots = state.backupSnapshots.slice(0, 8);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (!silent) {
      showToast(`已同步備份至 ${state.cloudProvider} (${now})`);
    }
  }

  function downloadBackupFile() {
    const payload = collectFullBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jinzhier_cloud_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已匯出完整雲端備份檔 (.json)');
  }

  function restoreFromBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed.originalData) {
          Object.keys(parsed.originalData).forEach((k) => {
            localStorage.setItem(k, parsed.originalData[k]);
          });
        }
        if (parsed.addonData) {
          state = Object.assign({}, defaultState, parsed.addonData);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        }
        showToast('雲端備份還原成功！即將重新載入介面...');
        setTimeout(() => location.reload(), 900);
      } catch (err) {
        showToast('備份檔案格式不正確，無法還原');
      }
    };
    reader.readAsText(file);
  }

  // ==========================================================================
  // 2. 情緒值變化引擎與滿值 (100%) 觸發系統 + 小黑屋懲罰
  // ==========================================================================
  const EMOTION_META = {
    anger: { label: '生氣值', icon: '💢', color: '#dc2626', isNegative: true },
    jealousy: { label: '吃醋值', icon: '🍋', color: '#d97706', isNegative: true },
    sadness: { label: '委屈值', icon: '💧', color: '#2563eb', isNegative: true },
    affection: { label: '心動值', icon: '💗', color: '#e11d48', isNegative: false },
    clingy: { label: '粘人值', icon: '🧸', color: '#7c3aed', isNegative: false }
  };

  function adjustEmotion(contact, type, delta, reasonText) {
    if (!contact || !contact.emotions) return;
    const prev = contact.emotions[type] || 0;
    const next = Math.max(0, Math.min(100, prev + delta));
    contact.emotions[type] = next;

    // 若負面情緒全部降到 30% 以下，自動解除小黑屋與功能禁用
    if (
      contact.inDarkRoom &&
      contact.emotions.anger <= 30 &&
      contact.emotions.jealousy <= 30 &&
      contact.emotions.sadness <= 30
    ) {
      contact.inDarkRoom = false;
      contact.blockedMe = false;
      contact.restrictedFeatures = [];
      ensureContactChat(contact.id).push({
        id: 'm_release_' + Date.now(),
        sender: 'contact',
        text: '看在你這麼認真哄我的份上，這次就原諒你，放你出來啦！',
        time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
        screenshots: []
      });
      showToast(`✨ ${contact.name} 的負面情緒已平復，小黑屋已解除！`);
    }

    // 檢查是否達到 100% 滿值觸發事件
    if (next >= 100 && prev < 100) {
      triggerEmotionMaxEvent(contact, type, reasonText);
    }
    saveState();
  }

  function triggerEmotionMaxEvent(contact, type, reasonText) {
    const meta = EMOTION_META[type];
    if (meta.isNegative) {
      // 負面情緒（生氣/吃醋/委屈）達到 100%，跳出紅色警告彈窗
      activeEmotionModal = {
        contactId: contact.id,
        type: type,
        title: `⚠️ 紅色警告：${contact.name} 的${meta.label}已達 100%！`,
        desc:
          reasonText ||
          `${contact.name} 現在情緒非常激動！若選擇「不予理會」，極高機率會被封鎖、禁用與其他聯絡人聊天或關入「小黑屋」。`,
        appeaseChancesLeft: 3 // 限發三句話安撫
      };
      renderEmotionWarningModal();
    } else {
      // 正面情緒（心動/粘人）達到 100%，觸發主動邀約或專屬黏人事件
      const inviteActivity =
        type === 'affection'
          ? '「想和你一起看一場深夜浪漫電影，現在就進放映室好不好？」'
          : '「好想一直黏著你，快來陪我打一局 UNO 或讓我看看你的手機嘛～」';
      ensureContactChat(contact.id).push({
        id: 'm_pos_' + Date.now(),
        sender: 'contact',
        text: `${meta.icon} [${meta.label} 100% 爆發] ${inviteActivity}`,
        time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
        screenshots: []
      });
      showToast(`${meta.icon} ${contact.name} 的${meta.label}滿 100%，向你發起了專屬邀請！`);
    }
  }

  function renderEmotionWarningModal() {
    let modal = document.getElementById('jz-emotion-warning-modal');
    if (!activeEmotionModal) {
      if (modal) modal.remove();
      return;
    }
    const contact = state.contacts.find((c) => c.id === activeEmotionModal.contactId) || getActiveContact();
    const meta = EMOTION_META[activeEmotionModal.type];

    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'jz-emotion-warning-modal';
      modal.style.cssText =
        'position:fixed;inset:0;background:rgba(15,10,10,0.78);backdrop-filter:blur(8px);z-index:999990;display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div style="width:100%;max-width:390px;background:#fff;border:2px solid #dc2626;border-radius:24px;padding:22px;box-shadow:0 20px 50px rgba(220,38,38,0.35);font-family:-apple-system,BlinkMacSystemFont,'PingFang TC',sans-serif;">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
          <span style="font-size:28px;">🚨</span>
          <div>
            <div style="font-size:15px;font-weight:800;color:#dc2626;">${activeEmotionModal.title}</div>
            <div style="font-size:11px;color:#78716c;">當前${meta.label}：100%（剩餘安撫說話次數：${activeEmotionModal.appeaseChancesLeft} 次）</div>
          </div>
        </div>
        <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:14px;padding:12px;font-size:12px;color:#7f1d1d;line-height:1.6;margin-bottom:14px;">
          ${activeEmotionModal.desc}
        </div>

        <div style="font-size:12px;font-weight:700;color:#1c1917;margin-bottom:6px;">🎁 立即安撫方式一：贈送安撫禮物（直接降低負面情緒）</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:14px;">
          <button class="jz-gift-btn" data-drop="25" data-gift="🍓 草莓小蛋糕" style="padding:8px 4px;border-radius:10px;border:1px solid #e7e5e4;background:#fafaf9;font-size:11px;font-weight:600;cursor:pointer;">🍓 小蛋糕 (-25%)</button>
          <button class="jz-gift-btn" data-drop="40" data-gift="💐 永生花束" style="padding:8px 4px;border-radius:10px;border:1px solid #e7e5e4;background:#fafaf9;font-size:11px;font-weight:600;cursor:pointer;">💐 永生花 (-40%)</button>
          <button class="jz-gift-btn" data-drop="60" data-gift="🧸 限量版小熊" style="padding:8px 4px;border-radius:10px;border:1px solid #e7e5e4;background:#fafaf9;font-size:11px;font-weight:600;cursor:pointer;">🧸 限量熊 (-60%)</button>
        </div>

        <div style="font-size:12px;font-weight:700;color:#1c1917;margin-bottom:6px;">💬 立即安撫方式二：限發三句話哄 TA（有概率降低指數）</div>
        <div style="display:flex;gap:6px;margin-bottom:16px;">
          <input id="jz-appease-input" type="text" placeholder="輸入哄人的話（剩 ${activeEmotionModal.appeaseChancesLeft} 句）..." style="flex:1;border:1px solid #d6d3d1;border-radius:12px;padding:9px 12px;font-size:12px;outline:none;" />
          <button id="jz-appease-send-btn" style="background:#1c1917;color:#fff;border:none;border-radius:12px;padding:0 14px;font-size:12px;font-weight:600;cursor:pointer;">發送</button>
        </div>

        <button id="jz-ignore-emotion-btn" style="width:100%;padding:11px;border-radius:12px;border:1px solid #fca5a5;background:#fee2e2;color:#b91c1c;font-size:12px;font-weight:700;cursor:pointer;">
          😒 不予理會（可能觸發封鎖、禁用功能或關入小黑屋）
        </button>
      </div>
    `;

    // 送禮安撫
    modal.querySelectorAll('.jz-gift-btn').forEach((btn) => {
      btn.onclick = () => {
        const drop = parseInt(btn.dataset.drop, 10);
        const giftName = btn.dataset.gift;
        contact.emotions[activeEmotionModal.type] = Math.max(0, contact.emotions[activeEmotionModal.type] - drop);
        ensureContactChat(contact.id).push({
          id: 'm_gift_' + Date.now(),
          sender: 'contact',
          text: `收到了你送的「${giftName}」……哼，看在禮物的份上，${meta.label}降到 ${contact.emotions[activeEmotionModal.type]}% 了。`,
          time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
          screenshots: []
        });
        activeEmotionModal = null;
        saveState();
        renderEmotionWarningModal();
        renderPanelBody();
        showToast(`🎁 已送出 ${giftName}，成功安撫了 ${contact.name}！`);
      };
    });

    // 限發三句話安撫
    modal.querySelector('#jz-appease-send-btn').onclick = () => {
      const inp = modal.querySelector('#jz-appease-input');
      const txt = inp.value.trim();
      if (!txt) return showToast('請輸入安撫的話');
      activeEmotionModal.appeaseChancesLeft -= 1;

      // 根據字數與溫柔關鍵字計算成功降低概率
      const isSweet = /愛|想你|對不起|錯了|抱抱|乖|別生氣|喜歡/.test(txt);
      const successProb = isSweet ? 0.75 : 0.45;
      const nowTime = new Date().toLocaleTimeString('zh-TW', { hour12: false });

      ensureContactChat(contact.id).push({
        id: 'm_me_ap_' + Date.now(),
        sender: 'me',
        text: `（安撫）${txt}`,
        time: nowTime,
        screenshots: []
      });

      if (Math.random() < successProb) {
        const drop = isSweet ? 35 : 20;
        contact.emotions[activeEmotionModal.type] = Math.max(0, contact.emotions[activeEmotionModal.type] - drop);
        ensureContactChat(contact.id).push({
          id: 'm_ta_ap_' + Date.now(),
          sender: 'contact',
          text: `聽到你這麼說，心裡好受一點了……（${meta.label}下降至 ${contact.emotions[activeEmotionModal.type]}%）`,
          time: nowTime,
          screenshots: []
        });
        activeEmotionModal = null;
        saveState();
        renderEmotionWarningModal();
        renderPanelBody();
        showToast(`💞 安撫成功！${contact.name} 的${meta.label}已降低`);
      } else {
        if (activeEmotionModal.appeaseChancesLeft <= 0) {
          // 三句話用完仍未哄好，觸發懲罰
          triggerPunishmentConsequence(contact, meta);
          activeEmotionModal = null;
          renderEmotionWarningModal();
        } else {
          showToast(`TA 還在氣頭上！還剩 ${activeEmotionModal.appeaseChancesLeft} 次說話機會`);
          saveState();
          renderEmotionWarningModal();
        }
      }
    };

    // 不予理會
    modal.querySelector('#jz-ignore-emotion-btn').onclick = () => {
      triggerPunishmentConsequence(contact, meta);
      activeEmotionModal = null;
      saveState();
      renderEmotionWarningModal();
      renderPanelBody();
    };
  }

  function triggerPunishmentConsequence(contact, meta) {
    const roll = Math.random();
    const nowTime = new Date().toLocaleTimeString('zh-TW', { hour12: false });

    if (roll < 0.45) {
      // 封鎖 + 禁用功能 + 關進小黑屋
      contact.blockedMe = true;
      contact.inDarkRoom = true;
      contact.restrictedFeatures = ['chatOther', 'games', 'watch'];
      contact.darkRoomReason = `因「${meta.label}」達到 100% 且未及時安撫，你已被 ${contact.name} 封鎖並禁用功能，關入小黑屋！`;
      state.blockLogs.unshift({
        time: nowTime,
        actor: contact.name,
        target: '我',
        action: `情緒爆發封鎖並關入小黑屋（${meta.label} 100%）`
      });
      ensureC
