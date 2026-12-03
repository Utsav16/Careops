/* CareOps caregiver app — today's visits, start travel, check in with the parent's code, log the visit, earnings.
   Hindi and Kannada strings are first drafts: have a native speaker review them before real use. */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, UI = SN.ui, B = SN.backend, AU = SN.authUI, API = SN.caregiverApi;
  const esc = U.esc;
  const { MIN, DAY } = U;
  const LANG_KEY = 'careops.caregiver.lang', LOG_KEY = 'careops.caregiver.log';

  const T = {
    en: {
      today: 'Today', week: 'Schedule', earn: 'Earnings', more: 'More', hello: 'Namaste',
      next: 'Next visit', now: 'Visit in progress', none: 'No more visits today', dayOff: 'Day off',
      start: 'Start travel', arrived: 'I have arrived', finish: 'Finish visit', late: 'Running late', cant: 'Can’t make it',
      code: 'Enter the visit code', codeHint: 'Ask the parent for the 4-digit code in their app', confirm: 'Confirm', back: 'Back',
      done: 'Visit complete', earned: 'earned', onway: 'On the way', leaveBy: 'Leave by', eta: 'ETA',
      howLate: 'How late will you be?', why: 'What happened?', thisWeek: 'This week', paid: 'Paid', log: 'Log activities',
      fed: 'Fed', nap: 'Nap', diaper: 'Diaper', play: 'Play', story: 'Story',
      note: 'Note for the parent', notePh: 'Ate well, napped 1–2:30, loved the blocks',
      week7: 'Next 7 days', visits: 'Visits', hours: 'Hours', rating: 'Rating', kit: 'Bring your play kit',
      urgent: 'Available for urgent jobs', urgentHint: 'The team may ask you to take same-day visits', left: 'left',
      doneLine: (n) => U.plural(n, 'visit') + ' done', training: 'Training', messages: 'Messages', profile: 'My profile',
      signOut: 'Sign out', language: 'Language', linkTitle: 'Link your caregiver profile',
      linkText: 'Enter the invite code your coordinator gave you.', link: 'Link', signedInAs: 'Signed in as',
      attemptsLeft: (n) => n + (n === 1 ? ' try left' : ' tries left'), locked: 'Too many wrong codes. Please call your coordinator.',
      call: 'Call coordinator', later: 'Later today', noVisits: 'No visits',
      payNote: 'Estimated from finished visits. The team confirms each weekly payout.', fiveStar: '5★ bonus',
      newMsg: 'New message', subject: 'Subject', message: 'Message', send: 'Send', replyPh: 'Write a reply…',
      resolved: 'Marked as resolved · reply to reopen', noMessages: 'Need help or want to change your schedule? Message the team here.',
      checkedIn: 'Checked in · the parent has been told', checkedInLate: (m) => 'Checked in · ' + m + ' min late',
      sentLate: 'The team and the parent can see your new arrival time', dropped: 'The team has been told to send a backup. Take care 🙏',
      finished: 'Visit complete · summary sent to the parent', started: 'The team can see you are on the way',
      noPayouts: 'No payouts yet', homeLang: 'Language at home',
      inactive: 'Your profile is not active right now. The team will assign visits when it is.',
      verification: 'Verification', idCheck: 'ID check', police: 'Police verification', trainingHrs: 'Training',
      pending: 'Pending', complete: 'Done', refreshers: 'Quick refreshers',
      tips: ['Choking: back blows, then abdominal thrusts (children over 1 year)', 'Safe sleep: on the back, on a firm surface, nothing loose nearby', 'Never give any medicine without the parent’s instruction', 'Wash hands before every feed and after every change'],
      drop: ['Unwell', 'Family emergency', 'Transport issue', 'Previous visit overran'],
      noRatings: 'No ratings yet', wrongCode: 'That code doesn’t match.', min: 'min', you: 'You', area: 'Home area', skills: 'Skills', langs: 'Languages', upcoming: 'Upcoming', retry: 'Try again',
    },
    hi: {
      today: 'आज', week: 'शेड्यूल', earn: 'कमाई', more: 'और', hello: 'नमस्ते',
      next: 'अगली विज़िट', now: 'विज़िट चल रही है', none: 'आज और कोई विज़िट नहीं', dayOff: 'छुट्टी',
      start: 'यात्रा शुरू करें', arrived: 'पहुँचने की पुष्टि करें', finish: 'विज़िट पूरी करें', late: 'देर हो रही है', cant: 'नहीं आ पाएँगे',
      code: 'विज़िट कोड डालें', codeHint: 'माता-पिता से उनके ऐप वाला 4 अंकों का कोड पूछें', confirm: 'पक्का करें', back: 'वापस',
      done: 'विज़िट पूरी हुई', earned: 'कमाए', onway: 'रास्ते में', leaveBy: 'निकलने का समय', eta: 'पहुँचने का समय',
      howLate: 'कितनी देर होगी?', why: 'क्या हुआ?', thisWeek: 'इस हफ्ते', paid: 'भुगतान हुआ', log: 'गतिविधि दर्ज करें',
      fed: 'खाना', nap: 'नींद', diaper: 'डायपर', play: 'खेल', story: 'कहानी',
      note: 'माता-पिता के लिए नोट', notePh: 'अच्छे से खाया, 1–2:30 सोए, ब्लॉक्स से खेले',
      week7: 'अगले 7 दिन', visits: 'विज़िट', hours: 'घंटे', rating: 'रेटिंग', kit: 'प्ले किट साथ लाएँ',
      urgent: 'तुरंत काम के लिए उपलब्ध', urgentHint: 'टीम आपको उसी दिन की विज़िट के लिए कह सकती है', left: 'बाकी',
      doneLine: (n) => n + ' विज़िट पूरी', training: 'ट्रेनिंग', messages: 'संदेश', profile: 'मेरी प्रोफ़ाइल',
      signOut: 'साइन आउट', language: 'भाषा', linkTitle: 'अपनी केयरगिवर प्रोफ़ाइल जोड़ें',
      linkText: 'अपने कोऑर्डिनेटर से मिला इनवाइट कोड डालें।', link: 'जोड़ें', signedInAs: 'साइन इन:',
      attemptsLeft: (n) => n + ' कोशिश बाकी', locked: 'बहुत बार गलत कोड डाला गया। कृपया अपने कोऑर्डिनेटर को कॉल करें।',
      call: 'कोऑर्डिनेटर को कॉल करें', later: 'आज बाद में', noVisits: 'कोई विज़िट नहीं',
      payNote: 'पूरी हुई विज़िट से अनुमान। हर हफ्ते का भुगतान टीम पक्का करती है।', fiveStar: '5★ बोनस',
      newMsg: 'नया संदेश', subject: 'विषय', message: 'संदेश', send: 'भेजें', replyPh: 'जवाब लिखें…',
      resolved: 'हल हो गया · दोबारा खोलने के लिए जवाब दें', noMessages: 'मदद चाहिए या शेड्यूल बदलना है? यहाँ टीम को संदेश भेजें।',
      checkedIn: 'चेक-इन हुआ · माता-पिता को बता दिया गया', checkedInLate: (m) => 'चेक-इन हुआ · ' + m + ' मिनट देर',
      sentLate: 'टीम और माता-पिता को आपका नया पहुँचने का समय दिख रहा है', dropped: 'टीम को बैकअप भेजने के लिए बता दिया गया है। ध्यान रखें 🙏',
      finished: 'विज़िट पूरी · सारांश माता-पिता को भेजा गया', started: 'टीम देख सकती है कि आप रास्ते में हैं',
      noPayouts: 'अभी कोई भुगतान नहीं', homeLang: 'घर की भाषा',
      inactive: 'आपकी प्रोफ़ाइल अभी सक्रिय नहीं है। सक्रिय होने पर टीम विज़िट देगी।',
      verification: 'सत्यापन', idCheck: 'आईडी जाँच', police: 'पुलिस सत्यापन', trainingHrs: 'ट्रेनिंग',
      pending: 'बाकी', complete: 'पूरा', refreshers: 'जल्दी याद करें',
      tips: ['दम घुटना: पहले पीठ पर थपकी, फिर पेट पर दबाव (1 साल से बड़े बच्चे)', 'सुरक्षित नींद: पीठ के बल, सख्त सतह पर, आसपास कुछ ढीला नहीं', 'माता-पिता के निर्देश के बिना कोई दवा न दें', 'हर बार खिलाने से पहले और डायपर बदलने के बाद हाथ धोएँ'],
      drop: ['तबीयत ठीक नहीं', 'परिवार में आपात स्थिति', 'आने-जाने की समस्या', 'पिछली विज़िट लंबी चली'],
      noRatings: 'अभी कोई रेटिंग नहीं', wrongCode: 'यह कोड मेल नहीं खाता।', min: 'मिनट', you: 'आप', area: 'घर का इलाका', skills: 'कौशल', langs: 'भाषाएँ', upcoming: 'आने वाली', retry: 'फिर से कोशिश करें',
    },
    kn: {
      today: 'ಇಂದು', week: 'ವೇಳಾಪಟ್ಟಿ', earn: 'ಗಳಿಕೆ', more: 'ಇನ್ನಷ್ಟು', hello: 'ನಮಸ್ಕಾರ',
      next: 'ಮುಂದಿನ ಭೇಟಿ', now: 'ಭೇಟಿ ನಡೆಯುತ್ತಿದೆ', none: 'ಇಂದು ಬೇರೆ ಭೇಟಿ ಇಲ್ಲ', dayOff: 'ರಜೆ',
      start: 'ಹೊರಡುತ್ತಿದ್ದೇನೆ', arrived: 'ನಾನು ತಲುಪಿದ್ದೇನೆ', finish: 'ಭೇಟಿ ಮುಗಿಸಿ', late: 'ತಡವಾಗುತ್ತಿದೆ', cant: 'ಬರಲು ಆಗುವುದಿಲ್ಲ',
      code: 'ಭೇಟಿ ಕೋಡ್ ನಮೂದಿಸಿ', codeHint: 'ಪೋಷಕರ ಆ್ಯಪ್‌ನಲ್ಲಿರುವ 4 ಅಂಕಿಯ ಕೋಡ್ ಕೇಳಿ', confirm: 'ಖಚಿತಪಡಿಸಿ', back: 'ಹಿಂದೆ',
      done: 'ಭೇಟಿ ಪೂರ್ಣಗೊಂಡಿದೆ', earned: 'ಗಳಿಸಿದ್ದು', onway: 'ದಾರಿಯಲ್ಲಿದ್ದೀರಿ', leaveBy: 'ಹೊರಡುವ ಸಮಯ', eta: 'ತಲುಪುವ ಸಮಯ',
      howLate: 'ಎಷ್ಟು ತಡವಾಗುತ್ತದೆ?', why: 'ಏನಾಯಿತು?', thisWeek: 'ಈ ವಾರ', paid: 'ಪಾವತಿಯಾಗಿದೆ', log: 'ಚಟುವಟಿಕೆ ದಾಖಲಿಸಿ',
      fed: 'ಊಟ', nap: 'ನಿದ್ದೆ', diaper: 'ಡೈಪರ್', play: 'ಆಟ', story: 'ಕಥೆ',
      note: 'ಪೋಷಕರಿಗೆ ಟಿಪ್ಪಣಿ', notePh: 'ಚೆನ್ನಾಗಿ ಊಟ ಮಾಡಿತು, 1–2:30 ನಿದ್ದೆ, ಬ್ಲಾಕ್‌ಗಳೊಂದಿಗೆ ಆಡಿತು',
      week7: 'ಮುಂದಿನ 7 ದಿನ', visits: 'ಭೇಟಿಗಳು', hours: 'ಗಂಟೆಗಳು', rating: 'ರೇಟಿಂಗ್', kit: 'ಆಟದ ಕಿಟ್ ತನ್ನಿ',
      urgent: 'ತುರ್ತು ಕೆಲಸಕ್ಕೆ ಲಭ್ಯ', urgentHint: 'ಅದೇ ದಿನದ ಭೇಟಿಗಳಿಗೆ ತಂಡ ನಿಮ್ಮನ್ನು ಕೇಳಬಹುದು', left: 'ಉಳಿದಿದೆ',
      doneLine: (n) => n + ' ಭೇಟಿ ಪೂರ್ಣ', training: 'ತರಬೇತಿ', messages: 'ಸಂದೇಶಗಳು', profile: 'ನನ್ನ ಪ್ರೊಫೈಲ್',
      signOut: 'ಸೈನ್ ಔಟ್', language: 'ಭಾಷೆ', linkTitle: 'ನಿಮ್ಮ ಕೇರ್‌ಗಿವರ್ ಪ್ರೊಫೈಲ್ ಜೋಡಿಸಿ',
      linkText: 'ನಿಮ್ಮ ಸಂಯೋಜಕರು ನೀಡಿದ ಆಹ್ವಾನ ಕೋಡ್ ನಮೂದಿಸಿ.', link: 'ಜೋಡಿಸಿ', signedInAs: 'ಸೈನ್ ಇನ್:',
      attemptsLeft: (n) => n + ' ಪ್ರಯತ್ನ ಉಳಿದಿದೆ', locked: 'ಹಲವು ಬಾರಿ ತಪ್ಪು ಕೋಡ್. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಸಂಯೋಜಕರಿಗೆ ಕರೆ ಮಾಡಿ.',
      call: 'ಸಂಯೋಜಕರಿಗೆ ಕರೆ ಮಾಡಿ', later: 'ಇಂದು ನಂತರ', noVisits: 'ಭೇಟಿ ಇಲ್ಲ',
      payNote: 'ಮುಗಿದ ಭೇಟಿಗಳಿಂದ ಅಂದಾಜು. ಪ್ರತಿ ವಾರದ ಪಾವತಿಯನ್ನು ತಂಡ ಖಚಿತಪಡಿಸುತ್ತದೆ.', fiveStar: '5★ ಬೋನಸ್',
      newMsg: 'ಹೊಸ ಸಂದೇಶ', subject: 'ವಿಷಯ', message: 'ಸಂದೇಶ', send: 'ಕಳುಹಿಸಿ', replyPh: 'ಉತ್ತರ ಬರೆಯಿರಿ…',
      resolved: 'ಪರಿಹರಿಸಲಾಗಿದೆ · ಮತ್ತೆ ತೆರೆಯಲು ಉತ್ತರಿಸಿ', noMessages: 'ಸಹಾಯ ಬೇಕೇ ಅಥವಾ ವೇಳಾಪಟ್ಟಿ ಬದಲಿಸಬೇಕೇ? ಇಲ್ಲಿ ತಂಡಕ್ಕೆ ಸಂದೇಶ ಕಳುಹಿಸಿ.',
      checkedIn: 'ಚೆಕ್-ಇನ್ ಆಗಿದೆ · ಪೋಷಕರಿಗೆ ತಿಳಿಸಲಾಗಿದೆ', checkedInLate: (m) => 'ಚೆಕ್-ಇನ್ ಆಗಿದೆ · ' + m + ' ನಿಮಿಷ ತಡ',
      sentLate: 'ತಂಡ ಮತ್ತು ಪೋಷಕರಿಗೆ ನಿಮ್ಮ ಹೊಸ ತಲುಪುವ ಸಮಯ ಕಾಣುತ್ತದೆ', dropped: 'ಬದಲಿ ವ್ಯಕ್ತಿಯನ್ನು ಕಳುಹಿಸಲು ತಂಡಕ್ಕೆ ತಿಳಿಸಲಾಗಿದೆ. ಕಾಳಜಿ ವಹಿಸಿ 🙏',
      finished: 'ಭೇಟಿ ಪೂರ್ಣ · ಸಾರಾಂಶವನ್ನು ಪೋಷಕರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ', started: 'ನೀವು ದಾರಿಯಲ್ಲಿರುವುದು ತಂಡಕ್ಕೆ ಕಾಣುತ್ತದೆ',
      noPayouts: 'ಇನ್ನೂ ಪಾವತಿ ಇಲ್ಲ', homeLang: 'ಮನೆಯ ಭಾಷೆ',
      inactive: 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಈಗ ಸಕ್ರಿಯವಾಗಿಲ್ಲ. ಸಕ್ರಿಯವಾದಾಗ ತಂಡ ಭೇಟಿಗಳನ್ನು ನೀಡುತ್ತದೆ.',
      verification: 'ಪರಿಶೀಲನೆ', idCheck: 'ಐಡಿ ಪರಿಶೀಲನೆ', police: 'ಪೊಲೀಸ್ ಪರಿಶೀಲನೆ', trainingHrs: 'ತರಬೇತಿ',
      pending: 'ಬಾಕಿ', complete: 'ಪೂರ್ಣ', refreshers: 'ತ್ವರಿತ ನೆನಪು',
      tips: ['ಉಸಿರುಗಟ್ಟಿದಾಗ: ಮೊದಲು ಬೆನ್ನಿಗೆ ತಟ್ಟಿ, ನಂತರ ಹೊಟ್ಟೆಯ ಒತ್ತಡ (1 ವರ್ಷ ಮೇಲ್ಪಟ್ಟ ಮಕ್ಕಳಿಗೆ)', 'ಸುರಕ್ಷಿತ ನಿದ್ದೆ: ಬೆನ್ನ ಮೇಲೆ, ಗಟ್ಟಿಯಾದ ಮೇಲ್ಮೈ, ಸುತ್ತ ಸಡಿಲ ವಸ್ತು ಇಲ್ಲ', 'ಪೋಷಕರ ಸೂಚನೆ ಇಲ್ಲದೆ ಯಾವುದೇ ಔಷಧಿ ನೀಡಬೇಡಿ', 'ಪ್ರತಿ ಊಟದ ಮೊದಲು ಮತ್ತು ಡೈಪರ್ ಬದಲಿಸಿದ ನಂತರ ಕೈ ತೊಳೆಯಿರಿ'],
      drop: ['ಆರೋಗ್ಯ ಸರಿಯಿಲ್ಲ', 'ಕುಟುಂಬದ ತುರ್ತು', 'ಸಾರಿಗೆ ಸಮಸ್ಯೆ', 'ಹಿಂದಿನ ಭೇಟಿ ತಡವಾಯಿತು'],
      noRatings: 'ಇನ್ನೂ ರೇಟಿಂಗ್ ಇಲ್ಲ', wrongCode: 'ಈ ಕೋಡ್ ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ.', min: 'ನಿಮಿಷ', you: 'ನೀವು', area: 'ಮನೆಯ ಪ್ರದೇಶ', skills: 'ಕೌಶಲಗಳು', langs: 'ಭಾಷೆಗಳು', upcoming: 'ಮುಂಬರುವ', retry: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
    },
  };
  // Labels for the shared sign-in screens.
  const AUTH = {
    hi: { signinTitle: 'साइन इन करें', email: 'ईमेल', password: 'पासवर्ड', signin: 'साइन इन', forgot: 'पासवर्ड भूल गए?', newHere: 'नए हैं?', createAccount: 'खाता बनाएँ', signupTitle: 'अपना खाता बनाएँ', name: 'आपका नाम', newPassword: 'पासवर्ड चुनें (8+ अक्षर)', signup: 'खाता बनाएँ', haveAccount: 'पहले से खाता है?', resetTitle: 'पासवर्ड रीसेट करें', resetHint: 'हम आपको नया पासवर्ड चुनने का लिंक ईमेल करेंगे।', resetSend: 'रीसेट लिंक भेजें', back: 'साइन इन पर वापस', wait: 'कृपया रुकें…', badEmail: 'कृपया सही ईमेल डालें।', needPassword: 'कृपया पासवर्ड डालें।', needName: 'कृपया अपना नाम डालें।', shortPassword: 'पासवर्ड में कम से कम 8 अक्षर रखें।', checkTitle: 'अपना ईमेल देखें', checkText: 'हमने आपके ईमेल पर पुष्टि का लिंक भेजा है। उसे खोलें, फिर यहाँ आकर साइन इन करें।', resetSent: 'अगर इस ईमेल का खाता है, तो रीसेट लिंक भेज दिया गया है।', newPassTitle: 'नया पासवर्ड चुनें', save: 'पासवर्ड सेव करें', passwordSaved: 'पासवर्ड बदल गया।' },
    kn: { signinTitle: 'ಸೈನ್ ಇನ್ ಮಾಡಿ', email: 'ಇಮೇಲ್', password: 'ಪಾಸ್‌ವರ್ಡ್', signin: 'ಸೈನ್ ಇನ್', forgot: 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?', newHere: 'ಹೊಸಬರೇ?', createAccount: 'ಖಾತೆ ರಚಿಸಿ', signupTitle: 'ನಿಮ್ಮ ಖಾತೆ ರಚಿಸಿ', name: 'ನಿಮ್ಮ ಹೆಸರು', newPassword: 'ಪಾಸ್‌ವರ್ಡ್ ಆಯ್ಕೆಮಾಡಿ (8+ ಅಕ್ಷರಗಳು)', signup: 'ಖಾತೆ ರಚಿಸಿ', haveAccount: 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?', resetTitle: 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ', resetHint: 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಆಯ್ಕೆಮಾಡಲು ನಿಮಗೆ ಲಿಂಕ್ ಇಮೇಲ್ ಮಾಡುತ್ತೇವೆ.', resetSend: 'ಲಿಂಕ್ ಕಳುಹಿಸಿ', back: 'ಸೈನ್ ಇನ್‌ಗೆ ಹಿಂದಿರುಗಿ', wait: 'ದಯವಿಟ್ಟು ಕಾಯಿರಿ…', badEmail: 'ದಯವಿಟ್ಟು ಸರಿಯಾದ ಇಮೇಲ್ ನಮೂದಿಸಿ.', needPassword: 'ದಯವಿಟ್ಟು ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ.', needName: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಹೆಸರು ನಮೂದಿಸಿ.', shortPassword: 'ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳ ಪಾಸ್‌ವರ್ಡ್ ಬಳಸಿ.', checkTitle: 'ನಿಮ್ಮ ಇಮೇಲ್ ನೋಡಿ', checkText: 'ನಿಮ್ಮ ಇಮೇಲ್ ಖಚಿತಪಡಿಸಲು ಲಿಂಕ್ ಕಳುಹಿಸಿದ್ದೇವೆ. ಅದನ್ನು ತೆರೆದು, ನಂತರ ಇಲ್ಲಿ ಸೈನ್ ಇನ್ ಮಾಡಿ.', resetSent: 'ಈ ಇಮೇಲ್‌ಗೆ ಖಾತೆ ಇದ್ದರೆ, ಲಿಂಕ್ ಕಳುಹಿಸಲಾಗಿದೆ.', newPassTitle: 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಆಯ್ಕೆಮಾಡಿ', save: 'ಪಾಸ್‌ವರ್ಡ್ ಉಳಿಸಿ', passwordSaved: 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಗಿದೆ.' },
  };
  const ACTS = ['fed', 'nap', 'diaper', 'play', 'story'];
  const LATE_MINUTES = [10, 20, 30, 45];

  const ls = {
    get(k, d) { try { const v = G.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { G.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const C = { phase: 'loading', data: null, tab: 'today', screen: null, sheet: null, lang: ls.get(LANG_KEY, 'en'), log: ls.get(LOG_KEY, {}), note: '', error: '', timer: null, brand: 'CareOps' };
  if (!T[C.lang]) C.lang = 'en';
  let root = null, dirty = false; // dirty: the user has typed into a field since the last full render
  const t = () => T[C.lang];
  const cg = () => (C.data ? C.data.caregiver : null);
  const visits = () => (C.data && C.data.visits) || [];
  const visit = (id) => visits().find((v) => v.id === id) || null;
  const supportTel = () => { const p = C.data && C.data.supportPhone; return p ? 'tel:' + String(p).replace(/[^\d+]/g, '') : ''; };
  const callBtn = (cls) => (supportTel() ? '<a class="ph-btn ' + (cls || 'line') + '" href="' + esc(supportTel()) + '">' + UI.icon('call', 16) + esc(t().call) + '</a>' : '');
  // ---------- navigation: every screen has its own address (#/earnings, #/thread/TK-…), so reload and Back work ----------
  const TABS = { today: '', week: 'schedule', earn: 'earnings', more: 'more' };
  const AUTH_HASH = /(access_token|error_description|type)=/;
  function routeFromHash() {
    const h = (G.location.hash || '').replace(/^#\/?/, '');
    if (AUTH_HASH.test(h)) return { tab: 'today', screen: null };
    const [a, b] = h.split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    if (a === 'schedule') return { tab: 'week', screen: null };
    if (a === 'earnings') return { tab: 'earn', screen: null };
    if (a === 'more') return { tab: 'more', screen: null };
    if (a === 'training' || a === 'profile' || a === 'new-message') return { tab: 'more', screen: { type: a === 'new-message' ? 'newmsg' : a } };
    if (a === 'thread' && b) return { tab: 'more', screen: { type: 'thread', id: b } };
    return { tab: 'today', screen: null };
  }
  function hashFor(tab, sc) {
    if (!sc) return '#/' + (TABS[tab] || '');
    if (sc.type === 'thread') return '#/thread/' + encodeURIComponent(sc.id);
    if (sc.type === 'newmsg') return '#/new-message';
    return '#/' + sc.type;
  }
  function applyRoute(r) { C.tab = r.tab; C.screen = r.screen; C.sheet = null; }
  function navigate(tab, screen, o) {
    const hash = hashFor(tab, screen);
    if (G.location.hash !== hash) G.history[o && o.replace ? 'replaceState' : 'pushState']({ careops: true }, '', hash);
    applyRoute(routeFromHash());
    G.scrollTo(0, 0);
    render();
  }
  function goBack() {
    if (G.history.state && G.history.state.careops) G.history.back();
    else navigate(C.tab, null, { replace: true });
  }
  const go = (screen) => navigate(screen ? 'more' : C.tab, screen);
  G.addEventListener('popstate', () => { if (C.phase === 'ready') { applyRoute(routeFromHash()); render(); } });
  const saveLog = () => {
    const keep = {};
    for (const v of visits()) if (C.log[v.id] && v.status !== 'completed') keep[v.id] = C.log[v.id];
    C.log = keep;
    ls.set(LOG_KEY, keep);
  };

  // ---------- data ----------
  // quiet: keep the current screen on errors. soft: skip the re-render while the user is typing (background polls).
  async function refresh(quiet, soft) {
    if (soft === undefined) soft = !!quiet;
    try {
      C.data = await API.state();
      C.error = '';
      if (C.data.brand) C.brand = C.data.brand;
      if (C.data.areas) GEO.setAreas(C.data.areas);
      C.phase = C.data.caregiver ? 'ready' : 'link';
      if (C.sheet && !visit(C.sheet.id)) C.sheet = null;
      saveLog();
    } catch (e) {
      if (!quiet) { C.error = e.message; C.phase = 'error'; }
    }
    render({ soft });
  }
  async function act(fn, okMsg, tone) {
    try { const r = await fn(); if (okMsg) UI.toast(okMsg, tone); await refresh(true, false); return r || {}; }
    catch (e) { UI.toast(e.message, 'error'); await refresh(true, false); return null; }
  }

  // ---------- render ----------
  function langBar() {
    return '<div class="ph-lang" role="group" aria-label="Language">' + [['en', 'EN'], ['kn', 'ಕನ್ನಡ'], ['hi', 'हिंदी']].map((l) => '<button class="' + (C.lang === l[0] ? 'on' : '') + '" data-act="c-lang" data-v="' + l[0] + '" lang="' + l[0] + '">' + l[1] + '</button>').join('') + '</div>';
  }
  function render(opts) {
    opts = opts || {};
    if (!root) return;
    const ae = G.document.activeElement;
    if (opts.soft && (dirty || C.sheet || (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)))) return;
    dirty = false;
    const focusId = ae && ae.id ? ae.id : null;
    const y = G.scrollY;
    G.document.documentElement.lang = C.lang;
    AU.labels = AUTH[C.lang] || {};
    let html;
    if (C.phase === 'connect') html = AU.connectView('The caregiver app');
    else if (C.phase === 'auth') html = '<div class="auth-lang">' + langBar() + '</div>' + AU.view();
    else if (C.phase === 'loading') html = AU.loadingView('…');
    else if (C.phase === 'error') html = AU.messageView('Something went wrong', '<p>' + esc(C.error) + '</p>', '<button class="btn primary block" data-act="c-retry">' + esc(t().retry) + '</button><button class="btn ghost block" data-act="c-signout">' + esc(t().signOut) + '</button>');
    else if (C.phase === 'link') html = shell(linkScreen(), false);
    else html = shell(body(), true) + sheet();
    root.innerHTML = html;
    if (opts.soft) G.scrollTo(0, y);
    if (focusId) { const el = G.document.getElementById(focusId); if (el) el.focus({ preventScroll: true }); }
    UI.renderOverlay();
  }
  UI.render = render;

  function shell(content, tabs) {
    return '<div class="mapp"><header class="mapp-top"><span class="brand-mark">' + UI.icon('heartFill', 16) + '</span><span class="t grow">' + esc(C.brand) + '</span>' + langBar() + '</header>' +
      '<main class="mapp-body">' + content + '</main>' + (tabs ? tabBar() : '') + '</div>';
  }
  function tabBar() {
    const unread = ((C.data && C.data.tickets) || []).filter((x) => x.status !== 'resolved' && x.messages.length && x.messages[x.messages.length - 1].from === 'ops').length;
    const tab = (k, icon, label, badge) => '<button class="ph-tab' + (C.tab === k && !C.screen ? ' on' : '') + '" data-act="c-tab" data-k="' + k + '">' + UI.icon(icon, 20) + '<span>' + esc(label) + (badge ? ' <span class="ph-badge">' + badge + '</span>' : '') + '</span></button>';
    return '<nav class="mapp-tabs" aria-label="Main">' + tab('today', 'home', t().today) + tab('week', 'calendar', t().week) + tab('earn', 'wallet', t().earn) + tab('more', 'list', t().more, unread) + '</nav>';
  }
  function body() {
    const sc = C.screen;
    if (sc) {
      if (sc.type === 'thread') return threadScreen(sc.id);
      if (sc.type === 'newmsg') return newMessageScreen();
      if (sc.type === 'training') return trainingScreen();
      if (sc.type === 'profile') return profileScreen();
    }
    if (C.tab === 'week') return weekTab();
    if (C.tab === 'earn') return earnTab();
    if (C.tab === 'more') return moreTab();
    return todayTab();
  }
  const back = (label) => '<div class="ph-row"><button class="icon-btn" data-act="c-back" aria-label="' + esc(t().back) + '">' + UI.icon('arrowL', 20) + '</button><div class="ph-h" style="font-size:19px">' + esc(label) + '</div></div>';

  function linkScreen() {
    return '<div class="ph-h">' + esc(t().linkTitle) + '</div><div class="ph-card"><div class="ph-sub">' + esc(t().linkText) + '</div>' +
      '<input id="c-code" class="ph-input" type="text" maxlength="12" placeholder="ABCD-EFGH" autocomplete="off" aria-label="Invite code" style="letter-spacing:.14em;font-size:22px"><div class="form-err" id="c-code-err"></div>' +
      '<button class="ph-btn go" data-act="c-redeem">' + esc(t().link) + '</button></div>' +
      '<p class="ph-sub" style="text-align:center">' + esc(t().signedInAs + ' ' + ((C.data && C.data.email) || '')) + ' · <button class="linkbtn" data-act="c-signout">' + esc(t().signOut) + '</button></p>';
  }

  // ---------- today ----------
  const kidsLine = (v) => (v.children || []).map((c) => c.name + ' (' + E.fmtAge(E.ageMonths(c.dob, v.start)) + ')').join(', ');
  function leaveBy(v) {
    const me = cg();
    const before = visits().filter((x) => x.id !== v.id && x.status !== 'cancelled' && x.end <= v.start && U.daysBetween(x.start, v.start) === 0).sort((a, b) => b.end - a.end)[0];
    const from = before ? before.area : me.area;
    return v.start - GEO.travelMin(from, v.area) * MIN;
  }
  function visitCard(v, now) {
    const tr = t();
    let status = '', actions = '';
    const twoButtons = '<div class="ph-2"><button class="ph-btn line" data-act="c-sheet" data-s="late" data-id="' + esc(v.id) + '">' + esc(tr.late) + '</button><button class="ph-btn line" data-act="c-sheet" data-s="drop" data-id="' + esc(v.id) + '">' + esc(tr.cant) + '</button></div>';
    if (v.status === 'assigned') {
      const lb = leaveBy(v);
      const tone = now > v.start ? 'critical' : now > lb ? 'serious' : 'info';
      status = '<span class="pill t-' + tone + '">' + UI.icon(tone === 'info' ? 'clock' : 'alert', 13) + esc(tr.leaveBy + ' ' + U.fmtTime(lb)) + '</span>';
      actions = '<button class="ph-btn go" data-act="c-start" data-id="' + esc(v.id) + '">' + UI.icon('nav', 18) + esc(tr.start) + '</button>' + twoButtons;
    } else if (v.status === 'en_route') {
      const lateNow = now > (v.eta || v.start);
      status = '<span class="pill t-' + (lateNow ? 'critical' : 'violet') + '">' + UI.icon(lateNow ? 'alert' : 'nav', 13) + esc(tr.onway + (v.eta ? ' · ' + tr.eta + ' ' + U.fmtTime(v.eta) : '')) + '</span>';
      actions = (v.codeLocked ? '<div class="banner critical">' + UI.icon('alert', 18) + '<div>' + esc(tr.locked) + '</div></div>' + callBtn('go')
        : '<button class="ph-btn go" data-act="c-sheet" data-s="code" data-id="' + esc(v.id) + '">' + UI.icon('lock', 18) + esc(tr.arrived) + '</button>') + twoButtons;
    } else if (v.status === 'checked_in') {
      const pct = U.clamp(((now - v.start) / (v.end - v.start)) * 100, 0, 100);
      const log = C.log[v.id] || {};
      status = '<span class="pill t-good"><span class="dot"></span>' + esc(U.fmtMins(Math.max(0, (v.end - now) / MIN)) + ' ' + tr.left) + '</span>';
      actions = '<div class="progress" style="height:8px"><i style="width:' + pct.toFixed(0) + '%"></i></div><div class="ph-k">' + esc(tr.log) + '</div><div class="ph-chips">' + ACTS.map((k) => '<button class="' + (log[k] ? 'on' : '') + '" data-act="c-log" data-id="' + esc(v.id) + '" data-k="' + k + '">' + (log[k] ? '✓ ' : '') + esc(tr[k]) + '</button>').join('') + '</div>' +
        '<button class="ph-btn ok" data-act="c-sheet" data-s="finish" data-id="' + esc(v.id) + '">' + UI.icon('check', 18) + esc(tr.finish) + '</button>';
    }
    const fam = v.family || {};
    const notes = [v.notes, fam.notes].filter(Boolean);
    return '<div class="ph-card hero"><div class="ph-row"><span class="ph-k grow">' + esc(v.status === 'checked_in' ? tr.now : tr.next) + '</span>' + status + '</div>' +
      '<div class="ph-big">' + esc(UI.range(v.start, v.end)) + '</div>' +
      '<div><div class="strong">' + esc(kidsLine(v)) + '</div><div class="ph-sub">' + esc([fam.name, E.CARE[v.careType] ? E.CARE[v.careType].label : ''].filter(Boolean).join(' · ')) + '</div></div>' +
      (fam.address || fam.society ? '<div class="ph-row small">' + UI.icon('pin', 15) + '<span>' + esc([fam.address, fam.society, v.areaName].filter(Boolean).join(', ')) + '</span></div>' : '') +
      (fam.language ? '<div class="ph-sub">' + esc(tr.homeLang + ': ' + fam.language) + '</div>' : '') +
      notes.map((n) => '<div class="ph-note">' + esc(n) + '</div>').join('') +
      '<div class="ph-trust"><span>' + UI.icon('gift', 12) + esc(tr.kit) + '</span></div>' + actions + '</div>';
  }
  function todayTab() {
    const me = cg(), tr = t(), now = Date.now();
    const today = visits().filter((v) => U.daysBetween(now, v.start) === 0);
    const open = visits().filter((v) => v.status === 'assigned' || v.status === 'en_route' || v.status === 'checked_in').sort((a, b) => a.start - b.start);
    const current = open.find((v) => v.status === 'checked_in') || open.find((v) => v.status === 'en_route') || open.find((v) => v.status === 'assigned' && (U.daysBetween(now, v.start) <= 0 || v.start - now < 3 * U.HOUR));
    const later = today.filter((v) => v !== current && v.status === 'assigned');
    const done = today.filter((v) => v.status === 'completed');
    const earned = U.sum(done, (v) => v.payout || 0);
    const sh = (me.shifts || [])[new Date(now).getDay()];
    const urgentCard = '<div class="ph-card" style="padding:12px 14px"><div class="ph-toggle"><div class="grow"><div class="strong">' + esc(tr.urgent) + '</div><div class="ph-sub">' + esc(tr.urgentHint) + '</div></div>' +
      '<button class="sw' + (me.urgentOptIn ? ' on' : '') + '" role="switch" aria-checked="' + !!me.urgentOptIn + '" aria-label="' + esc(tr.urgent) + '" data-act="c-urgent"></button></div></div>';
    return '<div><div class="ph-sub">' + esc(tr.hello) + ',</div><div class="ph-h">' + esc(U.firstName(me.name)) + ' 🙏</div></div>' +
      (me.status !== 'active' ? '<div class="banner info">' + UI.icon('info', 18) + '<div>' + esc(tr.inactive) + '</div></div>' : urgentCard) +
      (current ? visitCard(current, now) : '<div class="ph-card"><div class="ph-k">' + esc(tr.today) + '</div><div class="strong">' + esc(sh ? tr.none : tr.dayOff) + '</div>' + (done.length ? '<div class="ph-sub">' + esc(tr.doneLine(done.length) + ' · ' + U.inr(earned) + ' ' + tr.earned) + '</div>' : '') + '</div>') +
      (later.length ? '<div class="ph-k">' + esc(tr.later) + '</div>' + later.map((v) => '<div class="ph-card" style="padding:10px 14px"><div class="ph-row"><b>' + esc(UI.range(v.start, v.end)) + '</b><span class="grow"></span><span class="ph-sub">' + esc(v.areaName || '') + '</span></div><div class="ph-sub">' + esc(kidsLine(v)) + '</div></div>').join('') : '') +
      (done.length && current ? '<div class="ph-card" style="padding:10px 14px;background:#f1f9f1"><div class="ph-row">' + UI.icon('check', 16) + '<span class="strong grow">' + esc(tr.doneLine(done.length)) + '</span><b>' + U.inr(earned) + '</b></div></div>' : '');
  }

  // ---------- week ----------
  function weekTab() {
    const me = cg(), tr = t(), now = Date.now();
    let html = '<div class="ph-h">' + esc(tr.week7) + '</div>';
    for (let i = 0; i < 7; i++) {
      const d = U.addDays(U.startOfDay(now), i);
      const list = visits().filter((v) => U.daysBetween(d, v.start) === 0).sort((a, b) => a.start - b.start);
      const sh = (me.shifts || [])[new Date(d).getDay()];
      html += '<div class="ph-card" style="padding:10px 14px;gap:6px"><div class="ph-row"><b class="grow">' + esc(i < 2 ? U.fmtDay(d, now) + ' · ' + U.fmtDateShort(d) : U.fmtDate(d)) + '</b><span class="ph-sub">' + esc(sh ? U.fmtHour(sh[0]) + '–' + U.fmtHour(sh[1]) : tr.dayOff) + '</span></div>' +
        (list.length ? list.map((v) => '<div class="ph-row small"><span class="strong nowrap" style="min-width:104px">' + esc(UI.range(v.start, v.end)) + '</span><span class="grow ellipsis">' + esc(kidsLine(v)) + '</span><span class="ph-sub">' + (v.status === 'completed' ? '✓ ' : '') + esc(v.areaName || '') + '</span></div>').join('') : '<div class="ph-sub">' + esc(tr.noVisits) + '</div>') + '</div>';
    }
    return html;
  }

  // ---------- earnings ----------
  function earnTab() {
    const tr = t(), now = Date.now(), d = C.data;
    const ws = U.weekStart(now), we = ws + 7 * DAY;
    const week = visits().filter((v) => v.status === 'completed' && v.start >= ws && v.start < we);
    const bonus = week.filter((v) => v.rating === 5).length * (Number(d.pay.fiveStarBonus) || 0);
    const total = U.sum(week, (v) => v.payout || 0) + bonus;
    const hours = U.sum(week, (v) => Number(v.hours) || 0);
    const st = d.stats || {};
    return '<div class="ph-h">' + esc(tr.earn) + '</div><div class="ph-card hero"><div class="ph-k">' + esc(tr.thisWeek) + '</div><div class="ph-big">' + U.inr(total) + '</div>' +
      '<div class="ph-stat"><div><b>' + week.length + '</b><span>' + esc(tr.visits) + '</span></div><div><b>' + hours + '</b><span>' + esc(tr.hours) + '</span></div><div><b>' + U.inr(bonus) + '</b><span>' + esc(tr.fiveStar) + '</span></div></div>' +
      '<div class="ph-sub">' + esc(tr.payNote) + '</div></div>' +
      '<div class="ph-card" style="padding:12px 14px"><div class="ph-row"><span class="grow strong">' + esc(tr.rating) + '</span>' + (st.rating != null ? '<b>★ ' + Number(st.rating).toFixed(2) + '</b><span class="ph-sub">(' + (st.ratings || 0) + ')</span>' : '<span class="ph-sub">' + esc(tr.noRatings) + '</span>') + '</div>' +
      '<div class="ph-sub">' + esc(tr.doneLine(st.visits || 0)) + '</div></div>' +
      '<div class="ph-k">' + esc(tr.paid) + '</div>' + ((d.payouts || []).length ? '<div class="ph-list">' + d.payouts.map((p) => '<div class="ph-li" style="cursor:default"><div class="grow"><div class="strong">' + esc(U.fmtDateShort(p.weekStart) + ' – ' + U.fmtDateShort(p.weekStart + 6 * DAY)) + '</div><div class="ph-sub">' + esc([U.plural(p.visits || 0, 'visit'), p.paidAt ? U.fmtDateShort(p.paidAt) : '', p.ref].filter(Boolean).join(' · ')) + '</div></div><b>' + U.inr(p.amount) + '</b></div>').join('') + '</div>' : '<div class="ph-empty">' + esc(tr.noPayouts) + '</div>');
  }

  // ---------- more ----------
  function moreTab() {
    const tr = t(), tickets = C.data.tickets || [];
    const item = (act, icon, label, extra) => '<button class="ph-li" data-act="' + act + '">' + UI.icon(icon, 20) + '<span class="grow strong">' + esc(label) + '</span>' + (extra || '') + UI.icon('chevR', 16) + '</button>';
    const unread = tickets.filter((x) => x.status !== 'resolved' && x.messages.length && x.messages[x.messages.length - 1].from === 'ops').length;
    return '<div class="ph-h">' + esc(tr.more) + '</div><div class="ph-list">' + item('c-training', 'book', tr.training) + item('c-profile', 'user', tr.profile) + '</div>' +
      '<div class="ph-row"><div class="ph-k grow">' + esc(tr.messages) + (unread ? ' <span class="ph-badge">' + unread + '</span>' : '') + '</div><button class="btn sm" data-act="c-newmsg">' + UI.icon('plus', 14) + esc(tr.newMsg) + '</button></div>' +
      (tickets.length ? '<div class="ph-list">' + tickets.map((x) => { const last = x.messages[x.messages.length - 1]; return '<button class="ph-li" data-act="c-thread" data-id="' + esc(x.id) + '"><div class="grow" style="min-width:0"><div class="strong ellipsis">' + esc(x.subject) + '</div><div class="ph-sub ellipsis">' + esc(last ? (last.from === 'ops' ? C.brand + ': ' : tr.you + ': ') + last.text : '') + '</div></div><span class="ph-sub nowrap">' + esc(U.fmtRel(x.updatedAt, Date.now())) + '</span></button>'; }).join('') + '</div>' : '<div class="ph-empty">' + esc(tr.noMessages) + '</div>') +
      callBtn() + '<div class="ph-card"><div class="ph-sub">' + esc(tr.signedInAs + ' ' + (C.data.email || '')) + '</div><button class="ph-btn line" data-act="c-signout">' + esc(tr.signOut) + '</button></div>';
  }
  function trainingScreen() {
    const tr = t(), v = cg().verification || {};
    const hrs = Number(v.trainingHours) || 0;
    return back(tr.training) + '<div class="ph-card"><div class="ph-row"><b class="grow">' + hrs + ' / 48 h</b>' + (hrs >= 48 ? UI.pill(tr.complete, 'good', { sm: true, icon: 'check' }) : '') + '</div><div class="progress"><i style="width:' + U.clamp((hrs / 48) * 100, 0, 100).toFixed(0) + '%"></i></div>' +
      E.MODULES.map((m) => '<div class="ph-row small">' + UI.icon('book', 15) + '<span class="grow">' + esc(m.label) + '</span><span class="ph-sub">' + m.hours + 'h</span></div>').join('') + '</div>' +
      '<div class="ph-k">' + esc(tr.refreshers) + '</div>' + tr.tips.map((x, i) => '<div class="ph-card" style="padding:10px 14px"><div class="ph-row small">' + UI.icon(['alert', 'shield', 'lock', 'check'][i] || 'info', 16) + '<span>' + esc(x) + '</span></div></div>').join('');
  }
  function profileScreen() {
    const tr = t(), me = cg(), v = me.verification || {};
    const row = (label, ok, detail) => '<div class="ph-row small"><span class="grow">' + esc(label) + '</span>' + (ok ? UI.pill(detail || tr.complete, 'good', { sm: true, icon: 'check' }) : UI.pill(tr.pending, 'muted', { sm: true })) + '</div>';
    return back(tr.profile) + '<div class="ph-card"><div class="ph-row">' + UI.avatar(me, 'lg') + '<div class="grow"><div class="strong" style="font-size:16px">' + esc(me.name) + '</div><div class="ph-sub">' + esc(tr.area + ': ' + (me.areaName || me.area || '—')) + '</div></div></div>' +
      '<div class="ph-sub">' + esc(tr.langs + ': ' + ((me.languages || []).join(', ') || '—')) + '</div>' +
      '<div class="ph-sub">' + esc(tr.skills + ': ' + (E.SKILLS.filter((k) => (me.skills || []).includes(k.key)).map((k) => k.label).join(', ') || '—')) + '</div></div>' +
      '<div class="ph-card"><div class="strong">' + esc(tr.verification) + '</div>' + row(tr.idCheck, !!v.idAt, v.idAt ? U.fmtDateShort(v.idAt) : '') + row(tr.police, !!v.policeAt, v.policeAt ? U.fmtDateShort(v.policeAt) : '') + row(tr.trainingHrs, (Number(v.trainingHours) || 0) >= 48, (Number(v.trainingHours) || 0) + 'h') + '</div>';
  }
  function threadScreen(id) {
    const tr = t(), x = (C.data.tickets || []).find((k) => k.id === id);
    if (!x) return back(tr.messages) + '<div class="ph-empty">—</div>';
    const now = Date.now();
    return back(x.subject) + '<div class="thread">' + x.messages.map((m) => '<div class="bubble' + (m.from === 'caregiver' ? ' mine' : '') + '"><span class="who">' + esc(m.from === 'caregiver' ? tr.you : C.brand) + '</span>' + esc(m.text) + '<div class="tm">' + esc(U.fmtWhen(m.at, now)) + '</div></div>').join('') + '</div>' +
      (x.status === 'resolved' ? '<div class="ph-sub" style="text-align:center">' + esc(tr.resolved) + '</div>' : '') +
      '<form class="stack tight" data-form="c-reply" data-id="' + esc(x.id) + '"><textarea id="c-reply-text" name="text" rows="2" maxlength="1000" placeholder="' + esc(tr.replyPh) + '"></textarea><div class="form-err" data-err></div><button class="ph-btn go" type="submit">' + UI.icon('send', 16) + esc(tr.send) + '</button></form>';
  }
  function newMessageScreen() {
    const tr = t();
    return back(tr.newMsg) + '<form class="ph-card stack" data-form="c-newmsg"><div class="field"><label for="c-subj">' + esc(tr.subject) + '</label><input id="c-subj" name="subject" type="text" maxlength="120"></div>' +
      '<div class="field"><label for="c-text">' + esc(tr.message) + '</label><textarea id="c-text" name="text" rows="4" maxlength="1000"></textarea></div><div class="form-err" data-err></div><button class="ph-btn go" type="submit">' + UI.icon('send', 16) + esc(tr.send) + '</button></form>';
  }

  // ---------- sheets ----------
  function sheet() {
    if (!C.sheet) return '';
    const v = visit(C.sheet.id);
    if (!v) return '';
    const tr = t();
    let inner = '';
    if (C.sheet.type === 'code') {
      inner = '<form data-form="c-code" class="stack"><div class="ph-h">' + esc(tr.code) + '</div><div class="ph-sub">' + esc(tr.codeHint) + '</div>' +
        '<input class="ph-input" name="code" id="c-code-in" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code" aria-label="' + esc(tr.code) + '"><div class="form-err" data-err>' + esc(C.sheet.err || '') + '</div>' +
        '<button class="ph-btn go" type="submit">' + esc(tr.confirm) + '</button><button class="ph-btn soft" type="button" data-act="c-close">' + esc(tr.back) + '</button></form>';
    } else if (C.sheet.type === 'late') {
      inner = '<div class="ph-h">' + esc(tr.howLate) + '</div><div class="ph-2">' + LATE_MINUTES.map((m) => '<button class="ph-btn soft" data-act="c-late" data-m="' + m + '">' + m + ' ' + esc(tr.min) + '</button>').join('') + '</div><button class="ph-btn line" data-act="c-close">' + esc(tr.back) + '</button>';
    } else if (C.sheet.type === 'drop') {
      inner = '<div class="ph-h">' + esc(tr.why) + '</div>' + E.DROP_REASONS.map((r, i) => '<button class="ph-btn soft" data-act="c-drop" data-r="' + esc(r) + '">' + esc(tr.drop[i] || r) + '</button>').join('') + '<button class="ph-btn line" data-act="c-close">' + esc(tr.back) + '</button>';
    } else if (C.sheet.type === 'finish') {
      const log = C.log[v.id] || {};
      inner = '<form data-form="c-finish" class="stack"><div class="ph-h">' + esc(tr.finish) + '</div><div class="ph-chips">' + ACTS.map((k) => '<button type="button" class="' + (log[k] ? 'on' : '') + '" data-act="c-log" data-id="' + esc(v.id) + '" data-k="' + k + '">' + (log[k] ? '✓ ' : '') + esc(tr[k]) + '</button>').join('') + '</div>' +
        '<label class="ph-k" for="c-note">' + esc(tr.note) + '</label><textarea id="c-note" name="note" rows="3" maxlength="300" placeholder="' + esc(tr.notePh) + '">' + esc(C.note) + '</textarea>' +
        '<div class="form-err" data-err></div><button class="ph-btn ok" type="submit">' + UI.icon('check', 18) + esc(tr.done) + '</button><button class="ph-btn soft" type="button" data-act="c-close">' + esc(tr.back) + '</button></form>';
    }
    return '<div class="ph-sheet" data-act="c-backdrop"><div class="ph-sheet-b" role="dialog" aria-modal="true">' + inner + '</div></div>';
  }
  G.document.addEventListener('input', () => { dirty = true; }, true);
  function focusSoon(id) { setTimeout(() => { const i = G.document.getElementById(id); if (i) i.focus(); }, 30); }

  // ---------- actions ----------
  UI.act({
    'c-tab'(el) { navigate(el.dataset.k, null); },
    'c-back'() { goBack(); },
    'c-retry'() { start(); },
    'c-lang'(el) { C.lang = T[el.dataset.v] ? el.dataset.v : 'en'; ls.set(LANG_KEY, C.lang); render(); },
    async 'c-signout'() {
      stopPolling();
      await B.auth.signOut();
      Object.assign(C, { data: null, phase: 'auth', tab: 'today', screen: null, sheet: null, note: '', log: {} });
      G.history.replaceState(null, '', '#/');
      ls.set(LOG_KEY, {});
      AU.mode = 'signin';
      render();
    },
    async 'c-redeem'() {
      const input = G.document.getElementById('c-code'), err = G.document.getElementById('c-code-err');
      try { await API.redeem(input.value); await refresh(); }
      catch (e) { if (err) err.textContent = e.message; }
    },
    async 'c-urgent'(el) { el.disabled = true; await act(() => API.setUrgent(!cg().urgentOptIn)); },
    async 'c-start'(el) { el.disabled = true; await act(() => API.startTravel(el.dataset.id), t().started); },
    'c-sheet'(el) { C.sheet = { type: el.dataset.s, id: el.dataset.id }; render(); if (el.dataset.s === 'code') focusSoon('c-code-in'); },
    'c-close'() { C.sheet = null; C.note = ''; render(); },
    'c-backdrop'(el, e) { if (e.target === el) { C.sheet = null; render(); } },
    async 'c-late'(el) { const id = C.sheet.id; C.sheet = null; render(); await act(() => API.reportDelay(id, Number(el.dataset.m)), t().sentLate); },
    async 'c-drop'(el) { const id = C.sheet.id; C.sheet = null; render(); await act(() => API.drop(id, el.dataset.r), t().dropped, 'warn'); },
    'c-log'(el) {
      const l = C.log[el.dataset.id] || (C.log[el.dataset.id] = {});
      l[el.dataset.k] = !l[el.dataset.k];
      ls.set(LOG_KEY, C.log);
      const note = G.document.getElementById('c-note');
      if (note) C.note = note.value;
      render();
    },
    'c-training'() { go({ type: 'training' }); },
    'c-profile'() { go({ type: 'profile' }); },
    'c-newmsg'() { go({ type: 'newmsg' }); },
    'c-thread'(el) { go({ type: 'thread', id: el.dataset.id }); },
  });
  UI.form({
    async 'c-code'(form, fd) {
      const id = C.sheet.id, btn = form.querySelector('button[type=submit]');
      const code = String(fd.get('code') || '').replace(/\D/g, '');
      if (code.length !== 4) { UI.formError(form, t().codeHint); return; }
      if (btn) btn.disabled = true;
      try {
        const r = await API.checkIn(id, code);
        C.sheet = null;
        UI.toast(r.lateMinutes > 5 ? t().checkedInLate(r.lateMinutes) : t().checkedIn);
        await refresh(true, false);
      } catch (e) {
        const d = e.data || {};
        C.sheet = d.locked ? null : { type: 'code', id, err: d.attemptsLeft != null ? t().wrongCode + ' · ' + t().attemptsLeft(d.attemptsLeft) : e.message };
        if (d.locked) UI.toast(t().locked, 'error');
        await refresh(true, false);
        if (C.sheet) focusSoon('c-code-in');
      }
    },
    async 'c-finish'(form, fd) {
      const id = C.sheet.id, log = C.log[id] || {}, btn = form.querySelector('button[type=submit]');
      if (btn) btn.disabled = true;
      try {
        await API.complete(id, { fed: !!log.fed, nap: !!log.nap, diaper: !!log.diaper, activities: [log.play ? 'Free play' : null, log.story ? 'Story time' : null].filter(Boolean), note: String(fd.get('note') || '').trim().slice(0, 300) });
        delete C.log[id];
        ls.set(LOG_KEY, C.log);
        C.sheet = null;
        C.note = '';
        UI.toast(t().finished);
        await refresh(true, false);
      } catch (e) { UI.formError(form, e.message); if (btn) btn.disabled = false; }
    },
    async 'c-reply'(form, fd) {
      try { await API.send(form.dataset.id, null, fd.get('text'), null); await refresh(); }
      catch (e) { UI.formError(form, e.message); }
    },
    async 'c-newmsg'(form, fd) {
      try { const r = await API.send(null, fd.get('subject'), fd.get('text'), null); await refresh(true, false); navigate('more', { type: 'thread', id: r.id }, { replace: true }); }
      catch (e) { UI.formError(form, e.message); }
    },
  });

  // ---------- live updates ----------
  // The database bumps this account's "signal" row whenever its visits, pay or messages change; Realtime pushes
  // it here and we fetch fresh data at once (a new visit, a change of address, a reply from the team).
  function startLive(uid) {
    if (C.live) C.live.stop();
    C.live = B.live('caregiver-' + uid, [{ table: 'app_signals', filter: 'user_id=eq.' + uid }],
      () => { clearTimeout(C.liveT); C.liveT = setTimeout(() => refresh(true), 120); },
      (status) => { if (status === 'SUBSCRIBED') refresh(true); });
  }
  function schedulePoll() {
    clearTimeout(C.timer);
    const every = C.live && C.live.status === 'SUBSCRIBED' ? 30000 : 15000;
    C.timer = setTimeout(async () => { if (!G.document.hidden && (C.phase === 'ready' || C.phase === 'link')) await refresh(true); schedulePoll(); }, every);
  }

  // ---------- start-up ----------
  function stopPolling() { clearTimeout(C.timer); C.timer = null; if (C.live) { C.live.stop(); C.live = null; } }
  async function start() {
    stopPolling();
    C.phase = 'loading';
    render();
    try {
      const session = await B.auth.session();
      if (B.recovery) { B.recovery = false; if (session) { AU.mode = 'newpass'; C.phase = 'auth'; render(); return; } }
      if (!session) { C.phase = 'auth'; render(); return; }
      applyRoute(routeFromHash());
      await refresh();
      startLive(session.user.id);
      schedulePoll();
      G.dispatchEvent(new G.CustomEvent('careops:ready', { detail: { app: 'caregiver' } }));
    } catch (e) { C.phase = 'error'; C.error = e.message; render(); }
  }
  async function boot() {
    root = G.document.getElementById('app');
    AU.setup({ title: 'CareOps', tagline: 'For caregivers', onSignedIn: () => start() });
    if (!B.isConfigured()) { C.phase = 'connect'; render(); return; }
    try { await B.init('caregiver'); } catch (e) { C.phase = 'error'; C.error = e.message; render(); return; }
    B.auth.onChange((event) => { if (event === 'PASSWORD_RECOVERY') { stopPolling(); AU.mode = 'newpass'; C.phase = 'auth'; render(); } });
    try { const c = await B.rpc('get_public_config'); C.brand = c.brand || C.brand; AU.setup({ title: C.brand }); } catch (e) { /* offline: keep defaults */ }
    G.addEventListener('focus', () => { if (C.phase === 'ready') refresh(true); });
    await start();
  }
  G.addEventListener('error', (e) => UI.error(e.error || e.message));
  G.addEventListener('unhandledrejection', (e) => UI.error(e.reason));
  SN.caregiverApp = { state: C, render, refresh, T };
  if (G.document.readyState === 'loading') G.document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
