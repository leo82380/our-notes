# 밴드 로고 넣는 곳

이 폴더에 로고 파일을 넣고 `logos.json`에 파일 이름을 적으면, GitHub Pages의 모든 방문자에게 같은 로고가 보여요.
파일이 없거나 이름이 비어 있거나 불러오지 못하면, 해당 밴드는 색 배지 + 이름 글자로 보여요.

## 이름 규칙

| 밴드 | 키 | 권장 파일명 |
|---|---|---|
| MyGO!!!!! | `mygo` | `mygo.svg` 또는 `mygo.png` |
| Ave Mujica | `ave` | `ave.svg` 또는 `ave.png` |
| 夢限大みゅーたいぷ (Mugendai MewType) | `yume` | `yume.svg` 또는 `yume.png` |
| millsage | `mill` | `mill.svg` 또는 `mill.png` |
| 一家Dumb Rock! (Ikka Dumb Rock!) | `dumb` | `dumb.svg` 또는 `dumb.png` |

- 확장자는 svg, png, webp, jpg 중 하나. 영문 · 숫자 · `_` · `-` · `.` 만 사용
- 가로세로 비율은 그대로 두세요. 사이트가 높이만 맞추고 비율은 유지해요 (잘리거나 늘어나지 않아요)
- 배경이 투명한 파일을 권장해요. 밝은 판 위에 표시돼요
- 가로가 너무 긴 이미지는 최대 가로 길이에서 줄어들어요

## 적용 방법

1. 파일을 이 폴더에 넣기 (예: `assets/bands/mygo.svg`)
2. `logos.json`에서 해당 키의 값을 파일 이름으로 바꾸기 (예: `"mygo": "mygo.svg"`)
3. 커밋 · 푸시

> 이 사이트는 로고 파일을 포함하지 않아요. 파일을 넣는 사람이 해당 이미지의 이용 허락 범위를 확인해 주세요.
