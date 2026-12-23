# Sites 배포·DB API 운영 계획

## T067 · 개봉 장면용 카드 정보

[공개 앱](https://efsimulator.xyz.ci/simulator) v29에서 `scene-c156.js`와 발행본의 카드별 개봉 정보를 연결했다. 사이트 소스 `df250cc9cd5b65bcb1e7f3e1a1d47a64e4d0b2a5`, 버전 `appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_5a239ae7e130819187748fb30a6c8daf`, 배포 `appgdep_6b2b959996f88191b168f523834e84ae`를 확인했다. 장면 모듈 한 개, 기존 NOTICE와 동일 해시 자산 다섯 개를 유지한다. 공개 범위·환경 변수·도메인은 유지한다. 날짜·카드 마킹 등 같은 계약의 데이터 변경에는 앱 재배포가 필요 없다. 원격 데이터 반영과 소비 검증 결과는 모니터의 hosting.pipeline을 확인한다.

## T064 · 2026-12-17 KST · 판매 종료 팩 정렬

[선수팩](https://efsimulator.xyz.ci/packs)의 판매 종료 탭에서만 Big Time·Epic·Show Time 팩을 한 그룹으로 묶어 최신 출시일 순으로 표시한다. 출시일이 같으면 기존 판매 회차 ID 순서로 정렬하고 날짜가 없으면 그룹 끝에 배치한다. 이후에는 트렌드, 하이라이트, 등급 미확인 순서가 유지된다.

공개 앱 v28 소스 6b24e8937f4f87200dd2f128fae7bc7962f4bdc9, 버전 appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_4905034809348191be352dbfc5e30edb, 배포 appgdep_6b23bd0d8a348191be569e10a4a279af.

앱 검사 137건 통과. 공개 앱에서 배포 전후 목록을 대조했다. 종료 팩 30개 중 상위 17개가 최신 출시순이며 나머지 13개는 같은 순서다. Show Time 검색 결과 8개와 검색 해제 후 순서를 확인했다. 판매 중 8개와 시뮬레이터의 판매 중 8개·종료 30개 모두 원래 순서다.


## T063 · 2026-12-17 KST · 공개 도메인과 이전 주소 처리

공식 주소는 [efsimulator.xyz.ci](https://efsimulator.xyz.ci)다. efsimulator.hyunw09.chatgpt.site의 첫 화면은 새 도메인의 /packs로 바로 이동한다. /packs, /players, /simulator와 하위 경로는 쿼리를 포함해 유지한다. GET 및 HEAD에 HTTP 308을 반환하고 이동 응답에는 no-store를 설정한다.

API·3D 파일과 다른 호스트는 기존 처리를 사용한다. 도메인별 IndexedDB에 저장된 뽑기 기록은 자동 이관하지 않는다. DNS와 HTTPS가 활성화된 상태를 확인한 후 같은 공개 앱에 반영했다.

공개 앱 v27 소스 b34be7f8136b69a7a86b1b33cda40ef96c74999c, 버전 appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_de8d2c361644819195730febe85af4fb, 배포 appgdep_6b23bb2d8b78819194100b9b6e09e95a.

앱 검사 135건 통과. Worker 진입점 검사에서 새 주소와 기존 API·3D 요청이 원래 환경과 실행 컨텍스트를 전달하는지 확인했다. 공개 브라우저에서 기존 첫 화면과 POTW 10월 22일 팩의 시뮬레이터 링크, 팩 상세, 선수 상세가 새 주소의 해당 화면으로 이동하는 것을 확인했다. 선택한 팩의 인코딩과 #main-content 앵커가 유지됐다.


## T059 · C150 · 2026-12-17 KST · 운영 앱 v26

[공개 시뮬레이터](https://efsimulator.hyunw09.chatgpt.site/simulator) v26에서 scene-c150.js를 사용한다. 소스 5120fc62da547a72bf02ebbc487960033238627c, 버전 appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_29d083cfc4b88191a993ffe7279d1a01, 배포 appgdep_6b23b60393f881918d12db633393e196의 공개 성공을 확인했다.

기존 결과 창의 첫 카드가 Big Time·Epic·Show Time일 때만 트래핑 뒤 발리슛을 재생한다. 하이라이트 등 다른 선수 장면은 카메라가 뒤로 빠진 다음 공 착지로 이어진다. 트렌드는 선수 입장 없이 푸른 조명의 스탠다드 장면을 사용한다. 카메라 구도, 전체 화면, 첫 준비 최대 5초, 그래픽 5개, 추첨·저장과 기존 결과 창은 유지한다. v25와 자산 및 선수 설정은 동일하며 로딩 시 캐시 재사용 5건, 파일 1개 손상 시 그 파일만 다시 읽는 것을 확인했다. [37절](OPENING_3D.md)을 따른다.


## T059 · C149 · 2026-12-17 KST · 운영 앱 v25

[공개 시뮬레이터](https://efsimulator.hyunw09.chatgpt.site/simulator) v25에서 scene-c149.js를 사용한다. 소스 15aba67291277fb2e0ba76b6116c4ecb9e5d1d35, 버전 appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_0d42180014948191a6902b13994dfac2, 배포 appgdep_6b23b21581008191bffe5bf2a79d8a10의 공개 성공을 확인했다.

사용자 요청에 따라 별도 등판 확대와 해당 조명을 제거하고 첫 공개본 v21의 구도와 전환 시점을 복원했다. 유니폼 이름과 등번호는 원래 동작에서 보일 때만 표시한다. 전체 화면, 첫 준비 최대 5초, 고화질 시작, 기존 441장 마킹과 결과 창을 유지한다. 선수 표기에 따라 카메라를 변경하지 않는다. 운영 자료 7개의 구성은 [36절](OPENING_3D.md)을 따른다.


## T059 · C147–148 · 2026-12-17 KST · 운영 앱 v24

[공개 시뮬레이터](https://efsimulator.hyunw09.chatgpt.site/simulator)의 v24 배포가 2026-12-17 18시 47분 KST에 성공했다. 소스 659b0153edbbcc4e9e7a9a63d52793339033cb78, 버전 appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_bdbca76f0e7c8191bb536a87a22a30c8, 배포 appgdep_6b23afab8050819191d6ab968537e23f를 사용했다. v23에서 도입한 등판 연출은 그대로 쓰고, v24에서 개봉 중에만 배경 페이지의 스크롤바를 숨겼다.

v22로 전체 화면과 첫 재생 대기를 공개했다. v24에서는 버전이 고정된 scene-c148.js로 등판 자료와 카메라를 함께 적용했다. 이전 5개 해시 자산과 NOTICE를 그대로 쓴다. 새 팩을 추가할 때 등판 자료를 갱신하고 별도 버전으로 장면을 빌드한다. 앱의 public/studio-xi 파일 7개를 유지한다. 모바일 실기기 측정은 사용자 요청에 따라 보류했다. 개인 원자료·빌드 파일은 GitHub에 추가하지 않는다. [35절](OPENING_3D.md)에 재현 및 복귀 방법을 기록했다.


## T059 · C145–146 · 2026-12-17 KST · 기존 공개 앱 v21

기존 public 앱 v21의 소스는 945ba6eedf01079f56f9f6f75eb229488b8493e3, 버전은 appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_413ca53440f88191b0de9be9ad654993, 배포는 appgdep_6b23a6ff7d088191811a62f9983ad12e다. 2026-12-17 18시 11분 KST에 succeeded와 환경 revision 1, public·active를 확인했다. [공개 시뮬레이터](https://efsimulator.hyunw09.chatgpt.site/simulator)

v20에서 프레임 함수의 카메라 변수와 상태 확인 함수가 같은 이름을 사용해 첫 화면이 2D로 돌아갔다. v21은 함수를 ensureActive로 구분하고 scene-c146.js를 사용한다. 2D 대체 연출에서도 전원 일반 10장에 동일 그림을 보여 준다. 다음 앱 빌드는 Site의 public/studio-xi 파일 7개를 유지한다. GitHub에는 빌드 코드와 검사만 보관한다. 배포용 바이너리, 개인 검토 페이지와 원자료를 GitHub에 추가하지 않는다. 기존 API·검토 사이트의 접근 권한, 추첨·저장·정기 갱신과 T018은 유지한다. 검증과 복귀는 [34절](OPENING_3D.md)을 따른다.


> T036 자동 갱신의 최신 공통 완료 절차는 [AUTOMATION](AUTOMATION.md)을 따른다. 정상 변경은 비공개 묶음 저장·원격 발행·API/두 소비 사이트 전체 대조·GitHub 요약 영수증/CI 확인까지 수행하고 미완료 단계만 재개한다. 아래 과거 작업의 정기 커밋 금지는 코드/규칙/관리문서에 유지하되 검증 요약 고정 파일은 최신 승인으로 허용한다. 미검토 상품/원본 충돌과 실제 자동 반영 범위를 구분한다.

## T036 자동 갱신 소비 화면 — 전달 완료

두 기존 Site의 audience와 env revision1을 유지해 보이는 탭60초 버전 점검·focus/online 확인·원자 세대 교체·마지막 정상 자료 보존·부분 pagination 거부와 종료시각 로컬 투영을 배포했다. 데이터 변경은 API publication 발행만으로 연결되며 매번 소스 재배포를 요구하지 않는다.443전체/41실제앱/34viewer/15운영도구 회귀·두 TypeScript·Worker build와 규칙 해시를 확인했다.

| Site | source | 저장 version | 배포 |
| --- | --- | --- | --- |
| app | `fed69b36d3bf9ccc5f1409909a64ea6b49a35bfa` | `appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_81023e91a71c8191adbfb72bca3fbe45` | `appgdep_6ae2b7c5a13c81919c2578d86f067b36` succeeded |
| viewer | `d84f9aab43c0a41f224160961ee0c267a68a0611` | `appgprj_6ae0d64b624c8191b6266b96d48111f3~appgver_defab3a2418c8191b952a7dc1f3c9a0a` | `appgdep_6ae2b7ebd11c8191851ca5b9dc7b233a` succeeded |

정확한 실조회 시각·전량 해시·새 예약 실행 관찰 한계는 [T036 근거](../data/research/automation-audit-T036.json)에 기록한다. 이후 일반 데이터 변경에는 [운영 절차](AUTOMATION.md)에 따라 API·두 relay 전량 검증과 GitHub 고정 영수증/CI 확인을 수행한다.

## T035 목록 정렬 — 전달 완료

같은 실제 앱과 private audience를 유지해 팩/선수의 Epic·Show Time 우선 및 최신 출시순을 공통 적용한다. API/원본/발행규칙/예약은 변경하지 않는다. 402전체/28앱·타입/Worker build·production 목록/필터/명단 순서를 검증했다. Site source e53b63a075c4a37eb8e4087ad14149634e9c3cc7, 저장version appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_6baba892a1208191b4b07e0ec758a438, 배포 appgdep_6ae1a25e59708191992acf0be5f49546, 환경revision1·native succeeded·배포갱신2026-10-28T07:21:21.075057+00:00·기존 URL을 확인했다. GitHub 원격/CI 결과는 별도로 확인한다.

2026-10-28T07:22:13.771Z의 fresh hosted 조회에서 정렬 클라이언트 catalog-pages-BPISMwYT.js가HTTP200·로컬production과byte일치(SHA-256 3f76ddb1e45e31e6347ad3bf1857d4a07db570a96c1cb9c91b7974ba6b39d15a)했다. health/packs/players도HTTP200·같은publication의7팩70선수/8필드를 반환했다. Site51추적파일과 저장소서비스51파일은byte차이0이고 QA입력은배포archive에없다. 최종production화면의첫3팩/날짜26·22·15와기존카드오버레이도확인했다. hosted로그인UI직접클릭QA로확대하지않는다.

## T034 공통 카드 표시 — 전달 완료

기존 실제 앱 Site와 owner-private audience를 유지한 채 공통 Portrait의 OVR·포지션·영문 이름·겹침/크롭 표시를 수정한다. API/데이터/비밀값/자동화는 변경하지 않는다. 첨부 카드와 반응형 화면을 비교하고 공식 Worker build의 검증한 소스를 같은 Site에 저장/배포한다. 로컬 실제API snapshot production에서 미리보기/펼친명단/상세/모바일390/긴이름/시뮬레이터14portrait의 공통표시와clip/stacking을 확인했다.397전체/23앱회귀·TypeScript·공식Worker빌드가 통과했다. source8359d38a78c180b388732d15f2604881b742fc34, 저장version appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_c1b81ab56f348191ba9a927bd8cca591, 배포 appgdep_6ae1975e3ccc8191887d09d17f32119c, 환경revision1·native succeeded2026-10-28T06:34:22.594305+00:00·기존URL을 확인했다. hosted 로그인UI 직접클릭 QA와 로컬production QA를 구분하며 GitHub/CI는 최종 원격 확인 결과를 따른다.

2026-10-28T06:34:54.493Z의 fresh hosted 검증은9개 정상API·6직접페이지HTTP200, 같은publication의7팩70카드/선수8필드, adminGET400·POST405·clientsecret비포함을 확인했다. 배포된 원본글꼴2URL도HTTP200·50,440/48,060bytes 원본byte일치이며 실제HTML연결CSS에card-overall/eFootballStencil/card-labels가 포함됐다. Site추적49파일과저장소서비스49파일은byte차이0이고 QA entry/snapshot은배포archive에없다. hosted브라우저는로그인화면이므로직접클릭성공으로기록하지않는다.

## T033 production 상호작용 보완 — 전달 완료

같은 실제 앱 Site의 private audience를 유지해 선수/팩 navigation·팩 목록 명단 펼침·시뮬레이터 URL 이동과 인코딩된 상세 route ID 처리를 보완한다. production build에서 next/link/RSC prefetch TypeError와 route saleId encoded lookup 실패를 재현했다. 표준 a/full navigation과 안전한1회 decode를 적용한 뒤 회귀·동일 production 빌드의 snapshot fixture 브라우저 흐름을 검증하며, 별도 hosted/API 검증과 구분한다.

T032 당시 HTTP/API·직접 페이지 성공은 보존하고 이를 당시 미수행한 UI 상호작용 성공으로 재해석하지 않는다. 최종 검증 소스와 archive를 동일 Site에 저장/배포하고 source/버전/실제 응답을 확인한다. 최종 source `2e8f3239012956bd7a83a655a0a9d85dd2c7615b`, 저장 version `appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_f9b728ac6f348191b8cf20fb88596267`, 배포 `appgdep_6ae15e04d84081919c88e7ddac3fac5c`, 환경 revision1·native succeeded와 owner-private1명을 확인했다. 배포용 archive에서 QA snapshot/보조 entry를 제외한 것을 검사했다.397전체/23앱 회귀·TypeScript·Worker 빌드와 같은 production 빌드의 실제 API snapshot 브라우저 흐름을 검증했으며 hosted 인증 UI 클릭 QA로 바꾸어 기록하지 않는다. 재배포 뒤 fresh hosted9API/6페이지HTTP200·8필드/동일 publication·admin400/쓰기405·secret HTML/bundle 비포함을 별도로 확인했다. 정확한 시각/범위는 [T033 근거](../data/research/app-interactions-T033.json)와 WORKPLAN을 따른다. API/원본/규칙/자동화·audience는 변경하지 않는다.


## T032 실제 앱 서버/API 연동 배포 — 전달 완료

최신 사용자 지시에 따라 실제 eFsimulator 서버를 기존 API·검토 viewer와 분리해 제작한다. 새 Site `appgprj_6ae13ac0e9d88191978e6953f7286966`를 기본 owner-private으로 등록하고 project_id를 저장했다. 예상 origin은 `https://efsimulator.hyunw09.chatgpt.site`다. 이후 검증한 동일 source의 private 저장/배포와 실제 API/직접 페이지 조회를 확인했다. 실제 URL은 위 origin이며 등록만으로 성공을 추정하지 않았다.

구현 폴더는 `/workspace/sites/efsimulator`, 최종 관리 소스는 검증 후 `services/efsimulator-app/`에 복사한다. 기존 api-server-setup 브랜치와 API/viewer/Pages를 유지한다. 앱 서버는 private API의 정확한 origin과 서비스 credential을 서버 런타임에만 보유하고 조회를 중계한다. API8필드와 publication/회차/문자열ID를 재사용하며 root 원본/규칙/DB/일반 예약 설정을 이번 앱 개발에 맞춰 변경하지 않는다.

이번 앱은 선수/팩 목록·상세와 별도 시뮬레이터 진입 화면까지다. 실제 개봉 엔진·잔여 수 상태 변경·가격/리셋 규칙 확정·3D는 후속이다. source/의존 잠금·타입/테스트·공식 Worker 빌드를 검증하고 동일 소스를 Sites 저장소에 전달한 SHA로 private 저장/배포한다. 반환 배포 결과, 실제 서비스 인증으로 얻은 목록/상세와 버전 일치, credential 비노출, 가능한 직접 주소/브라우저 상호작용을 각각 확인한다. 최종 소스 복사 후 파일 역할/우선순위/연관/검토를 등록하고 GitHub 정상 반영·원격 내용·CI 상태를 확인한다.

실제 실행 결과는 WORKPLAN T032와 [구조화 근거](../data/research/sites-app-T032.json)에 기록했다. source `fd8b85fff6aabab4dd37aacf3398cfabbbc814d2`, 저장 version `appgprj_6ae13ac0e9d88191978e6953f7286966~appgver_5c621c014dcc8191a06b21c296d1b3a8`, 배포 `appgdep_6ae13cb4f0c8819180a8be1db7efc2fd`, 환경 revision1·native succeeded다. 실제 앱 origin의9개 정상 API 경로가 같은 publication을 반환했고 직접6페이지HTTP200·관리 중계400/쓰기405·클라이언트 bundle secret 비포함을 확인했다. 전체394테스트/앱20테스트·TypeScript·공식 Worker 빌드 통과와 실제Node24.22.1/npm11.9.0을 기록했다. local preview navigation/secret미설정 오류 UI만 브라우저로 확인했으며 hosted 실데이터 상호작용 QA는 로그인 장벽으로 미수행이다. 다음 추첨 규칙/엔진/2D와3D는 후속 범위다. 기존API 공개 전환·main 병합·Pages 교체·시간별 예약 프롬프트 변경을 자동 수행하지 않는다. 아래 T030/T025는 API 전달과 별도 데이터 viewer의 당시 이력이다.

> T030 최신 결정: T025의 검증된 private API 전달 범위로 API 개발은 완료한다. 아래 공개 운영 검토 대기 문구는 당시 이력이며 API 공개 전환은 private 서버 relay를 사용할 다음 실제 앱 설계의 필수 조건이 아니다. catalog-view는 별도 데이터 검토 도구다. 오류/운영 관찰은 유지보수로 분리하고 다음 제품 요구·UX·API 연동·추첨 규칙 설계는 T031을 따른다. 이번 문서 정리로 Site/데이터/자동화를 변경하지 않는다.


## T025 최신 실행 범위 — 2026-10-28 KST

사용자의 “위 순서에 맞게 배포 진행” 지시에 따라 아래 과거 준비 계획을 실제 비공개 배포 단계로 진행한다. API 소스 기준은 GitHub `api-server-setup`의 `services/catalog-api/`, 최신 가공 조회 앱은 별도 `services/catalog-view/`다. 기존 Pages 앱과 이관 제외 초기 Site를 그대로 보존한다. 소스 고정·원격 writer 보완·새 owner-private API Site/D1·publication 적재·원격 검증/복구·앱 중계·기존 시간별 갱신 연결이 이번 범위다. 공개 audience 전환은 구체적인 검토판에 대한 기존 검토·운영 절차를 따른다.

| 항목 | 현재 실행 기준 |
| --- | --- |
| API Site | `appgprj_6ae0d51638b481918f7767684a3cf38b`; owner-private 배포 성공; 저장/배포/source SHA·검증은 WORKPLAN T025 기록 |
| API origin | `https://efsimulator-catalog-api.hyunw09.chatgpt.site`; 실제 API private 배포 URL; 서비스 인증 후 ready와 현재 publication 검증 |
| API 저장 | D1 logical binding `DB`; raw 대신 `api_versions`, `api_records`, `api_current`의 가공 publication만 조회/적재 |
| 데이터 기준 | Library 최신 묶음의 CURRENT/RULES와 엄격 계약·전체 해시 검증. T028의7팩70카드는 시작 기준이며 현재 판매 개수 상수 아님 |
| 조회 앱 | `appgprj_6ae0d64b624c8191b6266b96d48111f3`, `https://efsimulator-catalog.hyunw09.chatgpt.site`; 실제5경로 HTTP200·동일 snapshot의7팩70카드와 한국어 HTML을 검증. 서비스 인증값은 서버에만 보관 |
| 최신 상태/검증 | [WORKPLAN T025](WORKPLAN.md#t025--apid1-비공개-배포와-원격-발행앱-연동)의 실제 배포·데이터·복구·앱·자동 실행 결과를 기준으로 판단 |

### 원격 publication 발행과 복구

1. 기본 read API와 분리된 `/api/admin/` 경로는 정해진 manifest·가공 record JSON만 받는다. SQL·raw·테이블 이름을 입력받지 않는다. 미설정 기본 모드는 서버 secret `ADMIN_PUBLISH_TOKEN`을 요구한다. owner-private이 실제 확인된 배포에서만 `PUBLISH_ACCESS_MODE=owner-private`을 설정해 Sites 플랫폼 접근 경계를 사용할 수 있다. 이 모드의 client는 `X-Catalog-Publisher: 1`을 보내고 Origin을 보내지 않는다. 공개 Site에서 이 모드를 사용하지 않는다.
2. private 플랫폼 접근은 `get_site`에서 받은 서비스 credential을 해당 Site의 `OAI-Sites-Authorization` 헤더로만 전달한다. 매 unattended 실행은 현재 Site가 여전히 소유자 전용인지 확인한다. audience가 달라졌거나 credential을 얻을 수 없으면 발행하지 않고 기존 정상본을 보존한다. CORS나 로그인 표시를 관리자 권한으로 대체하지 않는다.
3. `POST /api/admin/publications`로 불변 manifest를 등록하고 `PUT /api/admin/publications/{versionId}/records`로 최대50개씩 적재한다. 버전·키가 같은 record의 내용 변경, 선언 인원 초과, 잘못된 계약은 거부한다. 각 요청은2MiB, readback 페이지는100행, 전량 검증은20,000행/16MiB로 제한한다.
4. 전량 원격 rows를 읽어 schema·참조·live/archive 분할·카드 합집합·내용 해시를 대조한다. 개수 일치만으로 검증하지 않는다. 검증된 version만 `POST .../{versionId}/activate`의 expectedVersionId 비교 후 단일 current 포인터 전환으로 제공한다. 다른 writer가 먼저 바꾸면 거부한다.
5. 부분 적재·검증 실패·응답 중단은 이전 current를 유지한다. 완료한 동일 버전 재실행은 GET readback으로 확인하고 upload/activate를 생략한다. 이전 불변 버전은 삭제하지 않는다.
6. 데이터 복귀는 `POST .../{retainedVersionId}/rollback`에서 이전 내용을 다시 검증하고 expected-current 보호로 수행한다. 코드 저장 version 재배포와 별도이며 코드 복귀가 D1 migration/data를 자동 되돌린다고 가정하지 않는다. fresh 원격 실행과 재조회로 복구를 확인한다.

CLI는 `node scripts/lifecycle/publish-remote.mjs --root ABSOLUTE_WORKSPACE`를 API 소스 root에서 실행하며 stdin으로만 `{origin, serviceToken, expectedVersionId?}`를 제공한다. secret 모드를 사용할 때만 adminToken도 stdin에 넣는다. expectedVersionId 생략 시 현재 원격 버전을 먼저 읽은 값을 CAS 기준으로 고정한다. rollback은 `--root` 없이 `{operation:"rollback", origin, serviceToken, versionId, expectedVersionId?}`를 stdin으로 제공한다. credential은 인수·파일·환경 덤프·로그에 남기지 않는다. HTTPS의 정확한 Site origin만 허용하고 redirect를 따르지 않는다.

### 앱 연동과 반복 실행

별도 조회 앱은 서버에서만 `CATALOG_API_ORIGIN`, secret `CATALOG_API_SERVICE_TOKEN`을 사용해 지정한 API origin으로 GET을 전달한다. 브라우저는 조회 앱과 같은 origin의 경로만 호출한다. 관리 경로·다른 origin·redirect 중계는 거부하며 원격 오류를 화면에 표시한다. 기존 구형 정적 앱의 스키마를 신규 데이터로 덮어쓰지 않는다.

기존 시간별 작업에 검증된 원격 발행 단계를 연결하며 새 중복 예약을 만들지 않는다. 실제 가공 데이터 또는 판매 종료 전이가 있을 때만 갱신 결과를 발행하고 읽어 확인한다. HTML과 종료 상태가 같으면 기존 무변경 무응답 조기 종료를 유지한다. 403/429 대기·마지막 정상본 보존·예약 공통 규칙과 상품별 상태 분리도 유지한다. routine 데이터 갱신은 소스 재배포를 하지 않으며 source와 쓰기 권한을 각각 fresh unattended 실행에서 확인한다. 설정 저장만으로 자동 실행 검증을 통과 처리하지 않는다. T025에서는 새 빈 checkout·갱신된 지원 credential·fresh 서비스 접근·새 CLI replay를 검증했으며 다음 예약 실행의 결과는 아직 관측하지 않았다.

T025의 비공개 API/D1 적재·복구·별도 조회 앱 연동 검증은 완료했고 공개 운영은 사용자 검토 대기다. 전체367테스트·API129·relay14, 두 TypeScript 검사와 Worker 빌드가 통과했다. 실제 배포·데이터·앱·자동화 근거는 [구조화 결과](../data/research/sites-deployment-T025.json)에 보존한다. 브라우저 상호작용 QA는 로그인 화면에 막혀 미완료이며 HTTP/HTML 검증과 구분한다.

아래 T022/T023 설명과 검증 수치는 당시 이력이며 이번 실행 범위 제한으로 다시 적용하지 않는다.

> T024 최신 지시(2026-10-27): raw는 기존 형식을 유지하는 누적 원본이며 HTTP 조회에 사용하지 않는다. 가공 선수/팩은 공식 KR와 EFHub에서 같은 상품·회차가 확인된 대상만 누적한다. 선수 8개 필드, 팩의 선수 연결, 전체 중첩 live/archive와 파일별 로그를 구현한다. 과거의 모든 raw 항목 공개 API·얇은 아카이브·24시간 이관 대기는 이 결정으로 대체한다. [현재 데이터 계약](CATALOG_DATA_CONTRACT.md)을 우선한다.


> T023 최신 사용자 결정: API 전용 Site를 앱과 분리한다. GitHub api-server-setup의 services/catalog-api가 독립 소스 root이며 source export 후 새 Sites에 등록·전달한다. 이번 작업은 source/데이터 업로드 준비까지이며 실제 서비스 등록·배포·원격 DB 수입은 후속이다. [API 준비 확인서](API_SERVER_PREPARATION.md)를 따른다.

2026-10-26 T022: 사용자의 최신 결정에 따라 이후 배포는 **Sites**를 기본으로 한다. GitHub `Hyunwoo1205/efsimulator`의 `work`가 개발 기준이며 `main`은 운영 반영용이다. 이번에는 이관·호환성 확인과 문서를 갱신했고 서비스를 생성하거나 배포하지 않았다. [이관 확인서](MIGRATION_STATUS.md), [작업 계획](WORKPLAN.md), [전환 전 Pages 계획](https://github.com/Hyunwoo1205/efsimulator/blob/8ece93492608f4644e15f0952446e808b30c8f6c/docs/DEPLOYMENT.md)을 함께 참조한다.

## 1. 확인한 기능과 선택

| 항목 | 확인 결과 | 후속 실행 |
| --- | --- | --- |
| GitHub 소스 | `work` 기준 SHA 8ece934, 앱은 `web/*`, build는 `dist/` 출력 | GitHub를 기준으로 유지하고 Sites 소스 저장소와 SHA 대응 기록 |
| 정적 배포 | Sites는 `.openai/hosting.json`의 `static.directory=dist`를 지원 | T012에서 새 본 앱 Site를 등록하고 실제 반환 ID를 저장 |
| 정적 구조 검사 | 공식 `prepare-site-build.cjs`가 실제 산출물을 static으로 수락. 7파일 215,973 bytes 바이트 동일 | 프로젝트 ID 없는 로컬 구조 검사이며 실제 등록·배포 성공과 구분 |
| 서버/API | Sites 공식 Vinext starter는 Worker 서버 코드와 API 경로 지원 | T011에서 계약·이식 범위 확정, T016에서 실제 운영 검증 |
| DB/파일 | Sites는 D1 구조화 데이터와 R2 파일 binding을 제공·연결 | 실제 용량·쿼리·권한·비용·백업 확인 후 필요한 binding 선언 |
| 계정 연결 | 이번 대화에서 Sites 소유 목록 조회 성공 | 특정 Site 생성·쓰기 credential·배포·D1/R2 provisioning은 별도 미검증 |
| Node/npm | 저장소 24.19.0/11.9.0. 이번 실행 24.22.1/11.9.0 | 버전 기준은 변경하지 않음. 새 실행 환경의 차이와 CI 근거를 분리 |
| 기존 Pages | 실제 대시보드·현재 연결 상태·환경 설정은 이번 미조회 | 기존 설정을 자동 해제하거나 삭제하지 않음. 종료 전환은 별도 운영 작업 |

첫 검토판은 기존 정적 앱의 `dist`를 재사용한다. 최종 자체 API는 Sites의 Worker 서버 + D1을 우선 후보로 하고, 원문·이미지·불변 버전은 필요성과 권리를 확인해 R2를 사용한다. 앱과 API는 별도 Site에 두고 데이터 두 계층의 논리 경계를 유지한다. 서비스 간 인증·CORS·독립 배포·비용을 검증하고 GitHub 하위 API 소스만 export한다.

이는 기술적 가능성과 구현 방향이다. 실제 배포·데이터 수입·응답·운영 비용을 이미 검증한 결과가 아니다. Sites의 계정별 요금/쿼터는 현재 미확인이며 Cloudflare Free의 수치를 Sites 무료 보장으로 사용하지 않는다.

## 2. 소스와 공개 산출물

GitHub 저장소를 Sites가 자동 감시한다고 가정하지 않는다. 지원 흐름은 **검증된 소스 → Sites 제공 소스 저장소로 push → 같은 소스의 빌드 산출물 저장 → 저장 버전 배포**다. GitHub push와 Sites 배포는 별개다.

공식 `site-workflow.mjs`는 credential의 `remote_url`로 직접 push하며 영구 origin 설정을 교체하지 않는다. 따라서 기존 `work` 체크아웃과 GitHub origin을 유지할 수 있는 경로가 있다. 이미 Sites 원격 소스가 있다면 먼저 열고 선조 관계를 확인한다. 이력이 갈라졌거나 로컬 변경이 충돌하면 보존·조정 후 진행하며 강제 push하지 않는다. 실제 반환된 checkout 경로와 credential의 branch를 따르고 branch 이름이나 프로젝트 ID를 추측하지 않는다.

현재 저장소에는 `.openai/hosting.json`이 없다. 새 등록 시 반환된 진짜 `project_id`를 helper로 저장하고 FILE_SYNC에 등록한다. 등록 전 가짜 ID를 만들지 않는다. 로컬 진단 복사본의 ID 없는 manifest는 등록용 설정이 아니다. 기존 별도 Sites 초기 페이지와 소스는 이관에서 제외한 결정을 유지한다.

공개 정적 경계는 `dist/`다. raw 입력, `artifacts/catalog.sqlite`, 연구 자료, `.env`, 인증정보, 문서나 Git 이력을 공개 산출물에 넣지 않는다. 현재 루트의 7개 Pages 호환 파일은 생성물이며 계속 원본 `web/*`/seed에서 build/export한다. Sites 검증과 이전 Pages 전환 범위를 확인하기 전 호환 파일·도구·CI를 제거하지 않는다.

Sites source helper가 관리하는 소스 commit과 공개 archive는 구분한다. source helper가 반환한 `project_id`, `commit_sha`, `archive`를 그대로 사용하며 소스 push 뒤 archive 내용이 바뀌면 새로 검증·저장한다. GitHub SHA, Sites source SHA, 데이터 버전, 저장 version ID, 배포 ID, URL 대응을 배포 기록에 남긴다.

## 3. 정적 앱과 Worker API의 경계

정적 manifest는 `static.directory`로 공개 파일을 지정한다. **정적 빌드와 D1/R2 runtime binding·DB migration을 함께 사용할 수 없다.** 정적 JSON 제공에서 동적 DB API로 확장할 때 Worker 빌드로 전환하고 static 설정을 제거한다. 공식 starter와 `sites()` 빌드 통합을 유지하며 기존 앱 전체를 무조건 재작성하지 않는다.

Sites 서버는 Cloudflare Workers에서 실행된다. 스킬 문서 기준 isolate 메모리는 128MB이며 외부 연결은 HTTP 기반, raw TCP는 사용할 수 없다. 장시간 상주하는 일반 Node 서버나 로컬 디스크 DB를 그대로 올리는 방식으로 설계하지 않는다. 현재 `scripts/serve.mjs`는 `node:http` 정적 미리보기이며 운영 API가 아니다. 현재 `node:sqlite`는 오프라인 검증·staging에 재사용할 수 있지만 hosted 영속 저장은 D1 접근 코드로 구현한다.

D1 schema는 실제 raw·관계·개정 계약을 확정한 뒤 설계한다. 스키마 migration은 작은 schema-only 변경으로 유지하고, 대량 seed·backfill은 별도 인증 배치 수입으로 처리한다. 적용된 migration SQL·snapshot·journal은 불변이며 후속 변경은 새 migration으로 추가한다. 배포 실패에도 migration이 적용됐을 수 있으므로 상태를 확인한 뒤 복구한다. 한 prepare 호출에는 SQL 한 문장을 사용하고 여러 문장은 batch로 처리한다. 요청 처리 중 테이블 생성·변경을 하지 않는다.

전체 누적 API와 사이트 API는 범위·권한·버전을 분리한다. 기존 제안인 `/catalog-api/v1/`와 `/site-api/v1/`는 아직 미구현 경로다. 원문 공개 권리와 이미지 저장·재배포 조건을 확인한 필드만 노출한다. 공개 Site의 관리 쓰기는 별도 서버 인증·권한 확인을 요구한다. private Site의 서비스 접근은 지원되는 서버 credential로만 수행하며 브라우저 코드나 Git에 넣지 않는다. 로그인 여부와 관리자 권한은 별도로 검사한다.

## 4. T012 — Sites 비공개 검토 배포

입력은 T011에서 검증한 현행 한 팩 표본, 부분 범위 표시, 로컬 검사 결과다.

1. 실제 앱을 기준으로 새 Site를 한 번 등록하고 기본 private 상태·반환 ID를 보존한다. 이관 제외한 예전 초기 Site를 재사용하지 않는다. 등록·credential 작업은 배포 구현 단계에 수행한다.
2. 정적형 또는 Worker형 manifest, source 전달 경로, 데이터·공개 범위·직전 정상본을 확정한다. 실제 source helper가 반환한 checkout을 사용한다.
3. 저장소 관리 검사·관련 테스트·표본 재현·build와 필요한 브라우저 검사를 수행한다. 고정 도구 버전과 환경 차이를 기록한다. 기존 Pages 사본을 유지하는 동안 `pages:check`도 통과해야 한다.
4. 공식 Sites build helper는 저장소 `package.json`의 build script를 실행할 수 있다. source helper로 검증 소스를 commit/push하고 같은 상태에서 archive를 만든다. 이미 성공한 검사를 입력 변경 없이 반복하지 않는다.
5. owner-private audience를 확인한 뒤 지원되는 private 저장·배포 도구를 사용한다. Sites의 URL은 private이더라도 실제 hosted 배포 URL이며 별도 테스트 인프라로 단정하지 않는다.
6. 정확한 SHA·version·배포 ID·URL과 관측 시간을 기록한다. 깊은 상품/카드 주소, 새로고침, JSON/이미지, 없는 자산의 404, 모바일, 접근성, 실패 fallback을 확인한다.
7. 사용자에게 범위·미확인·동작·비용/용량 확인 결과를 보여주고 검토 내용을 반영한다.

기존 `_redirects`와 `_headers`는 파일로 보존됐을 뿐 Sites에서의 적용 의미는 이번에 검증하지 않았다. 실제 라우팅에서 상세 주소가 홈으로 redirect되지 않고 없는 JSON을 HTML 200으로 돌려주지 않아야 한다. 맞지 않으면 제한된 정적 경로 생성 또는 Worker 라우팅을 구현하고 같은 동작을 다시 검사한다. 전역 SPA fallback으로 없는 데이터·자산을 숨기지 않는다.

## 5. T013 — 검토 후 운영 반영

기존 프로젝트의 검토→운영 승인 구분을 유지한다. 구체적인 검토판·동작·데이터 범위·공개 대상·전환 설정을 확인한 뒤 해당 범위의 운영 반영을 수행한다. 이번 인수인계 요청은 실제 배포나 main 병합 단계까지 실행한 것이 아니다.

- 검토한 source SHA·데이터 버전·직전 정상본을 고정하고 GitHub main 반영과 Sites audience/운영 반영을 구분해 기록한다.
- Sites 공개 배포·사용자 접근 변경은 지원 도구로 수행하고 현재 audience를 임의 변경하지 않는다.
- 실패 시 소스/앱 버전 복구와 DB migration·데이터 포인터 복구를 별도로 검증한다. 앱 rollback이 D1 schema/data rollback을 자동 수행한다고 가정하지 않는다.
- 기존 Pages 연결의 해제·도메인 전환·루트 호환 생성물 제거는 실제 설정과 복구 경로를 확인한 뒤 별도 영향 검토를 거친다. Sites 사용 결정만으로 기존 서비스를 삭제하지 않는다.

## 6. T015/T016 — 자동 갱신·자체 API 운영

사이트 방문 GET은 이미 검증·저장된 버전만 읽는다. 갱신 writer는 정상 허용 출처 관측→검증→누적 신규/개정 보존→현행 projection→원자적 발행을 수행한다. 누락·오류·빈 응답으로 누적 엔티티나 마지막 정상본을 지우지 않는다. 실제 종료 시각을 지난 팩을 오래된 정상본만으로 판매 중이라 표시하지 않는다.

Sites 연계 자동화와 지원되는 외부 작업 실행 경로를 비교하되, source 접근과 Site 쓰기 권한을 각각 검증한다. 서비스 인증, single-writer, 중복 실행, 재시작, 오류/급감, 게시 실패, 독립 백업·복원, 비용을 검증한 뒤 스케줄을 설정한다. fresh unattended 실행에서 데이터를 쓰고 다시 읽어 확인해야 한다. 이번에는 자동화를 만들거나 활성화하지 않았다.

일상적인 DB 데이터 갱신은 앱 전체 배포와 분리한다. 정적 snapshot을 사용하는 동안은 의미 있는 변화가 있을 때 필요한 버전만 발행하고 변경 없음 실행은 건너뛴다. 과거 Pages의 월 빌드 수를 Sites의 한도로 복사하지 않는다. RTO/RPO·보존 기간은 DATA_LIFECYCLE의 제안값을 실제 복구 시험으로 확정한다.

Sites의 실제 DB·요청·저장·파일 한도, 비용, 백업과 안정 공급을 충족하지 못할 때 대안을 비교한다. 보유 OCI는 ARM64·접속·운영·비용·백업을 실측할 차선 후보이며 현재 사용 가능하다고 확정하지 않는다.

## 7. 3D 자산과 검증 근거

3D 렌더링은 브라우저에서 수행하고 서버는 검증된 데이터·정적 자산을 제공한다. 압축·LOD·지연 로딩·해제·2D fallback·저사양 모바일 성능과 파일 크기·요청·저장비를 측정한다. 현재 3D 모델·파이프라인은 미구현이다. R2나 별도 서버는 실제 크기·권리·요금이 확인됐을 때만 채택한다.

이번 기능 판단의 근거는 현재 제공된 Sites 스킬과 배포 helper 코드다.

- Sites SKILL.md: 정적/Worker 빌드, source helper, private 저장·배포, Workers 실행 제약.
- `references/storage.md`: D1/R2 binding, schema-only migration, 데이터 수입 분리.
- `references/identity-and-secrets.md`: private service access, 공개 쓰기 인증, secret 보관.
- `references/recurring-updates.md`: 독립 source/writer 권한·unattended 읽기 확인·데이터와 재배포 분리.
- `templates/vinext-starter/README.md`: 서버 entrypoint·D1·local/hosted 분리·공식 빌드 통합.
- `scripts/site-workflow.mjs`: 기존 Git 체크아웃 검증, direct URL push, 원격 이력 충돌 보호.
- `scripts/build-site.mjs`와 `skills/sites/scripts/prepare-site-build.cjs`: package build 재사용, static 디렉터리와 entrypoint 검사, static의 binding/migration 금지.

로컬 검사 위치와 해시·검증 범위는 [구조화 확인서](../data/research/work-migration-verification.json)에 보존한다. 실제 Sites 배포·API·DB·캐시·라우팅·계정별 비용 검증은 후속 작업이다.
