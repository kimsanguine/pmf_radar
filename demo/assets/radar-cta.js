// 공유 헤더(site-system v1)의 "첫 Loop 진단" 버튼은 옛 Tally 폼을 가리킨다(v1 freeze라 공유 파일은 고치지 않는다).
// radar에서는 이 버튼을 habix.ai 문의 폼으로 보낸다. 공유 모듈이 헤더를 그린 뒤 실행되도록 모듈 바로 다음에 defer로 싣는다.
document.addEventListener('DOMContentLoaded', () => {
  const cta = document.querySelector('.hx-site-header .hx-cta');
  if (!cta) {
    console.warn('radar-cta: 공유 헤더의 .hx-cta를 찾지 못해 문의 버튼이 옛 주소로 남는다');
    return;
  }
  cta.href = 'https://habix.ai/contact?source=radar';
  cta.removeAttribute('target');
  cta.removeAttribute('rel');
});
