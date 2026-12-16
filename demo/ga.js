'use strict';
// Google Analytics 4. habix.ai와 같은 속성에 쌓이고 GA의 '호스트 이름'으로 나눠 본다.
window.dataLayer = window.dataLayer || [];
function gtag() { dataLayer.push(arguments); }
// 광고 신호는 gtag('js')보다 먼저 set으로 꺼야 첫 전송부터 적용된다
gtag('set', 'allow_google_signals', false);
gtag('set', 'allow_ad_personalization_signals', false);
gtag('js', new Date());
gtag('config', 'G-2Y0CL2EY4Z');
if (location.hostname === 'radar.habix.ai') {  // 로컬과 미리보기는 통계에 섞지 않는다
  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=G-2Y0CL2EY4Z';
  document.head.append(tag);
}
