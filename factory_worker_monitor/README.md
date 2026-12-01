# FactoryWatch — 공장 작업자 안전 모니터링

[Sanjarbek9706/computer_vision](https://github.com/Sanjarbek9706/computer_vision) 프로젝트를 위한 한국어 프런트엔드 데모입니다. 사용자가 제공한 장비 사진을 참고해 만든 **작업장 구석 카메라 시점의 장비 조립 데모 이미지**를 사용합니다. 작업자 한 명이 장비 한 대를 조립하는 장면입니다. 생성된 이미지는 실제 작업 기록이 아닙니다.

## 실행

```bash
python3 -m http.server 8765 --directory dist
```

브라우저에서 `http://localhost:8765`를 엽니다. 카메라는 HTTPS 또는 localhost에서만 사용할 수 있습니다.

## 모델 API 연결

화면의 **모델 연결**에서 `POST /predict` 주소를 저장하세요. 사용자가 **분석하기**를 누르면 선택한 이미지 또는 현재 영상 프레임이 `multipart/form-data`의 `image` 필드로 전송됩니다. 응답 예시:

```json
{
  "detections": [
    {"label": "person", "confidence": 0.96, "bbox": [0.64, 0.38, 0.21, 0.42]},
    {"label": "helmet", "confidence": 0.94, "bbox": [0.68, 0.39, 0.06, 0.07]}
  ],
  "summary": {"workers": 1, "helmets": 1, "alerts": 0},
  "events": [{"title": "작업자 감지", "detail": "A구역", "severity": "info"}]
}
```

`bbox`는 `[x, y, width, height]`이며 0–1 범위의 정규화 좌표 또는 원본 이미지 픽셀 좌표를 지원합니다. `summary`와 `events`는 선택 사항입니다. API는 사이트 도메인에 대한 CORS 접근을 허용해야 합니다. API 주소는 사용자의 브라우저 `localStorage`에만 저장됩니다.

현재 저장소의 `menu_detector_model.ipynb`는 음식 분류용이므로 작업자나 안전모를 탐지하지 못합니다. 실제 감지를 위해서는 작업자·안전 장비용 객체 탐지 모델과 API가 필요합니다. 화면의 초기 수치와 이벤트는 데모이며, 사용자가 분석 버튼을 누르기 전에는 카메라 프레임을 전송하지 않습니다.
