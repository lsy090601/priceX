/**
 * PRICEX 디자인 토큰 (Figma: 숦챌 / Page 1 기준)
 * 화면에서 색상·크기를 직접 쓰지 말고 이 파일의 값을 사용하세요.
 */

export const Colors = {
  primary: '#007529', // 로고, 주요 버튼
  divider: '#e5e5e5',
  caption: '#757575',
  rising: '#ff3333',
  falling: '#3351ff',
  primaryPressed: '#005c20',
  white: '#ffffff',
  black: '#000000',
  text: '#000000',
  textMuted: '#9d9d9d', // 로그인 화면 보조 텍스트·placeholder
  textSubtle: '#b5b5b5', // 회원가입 라벨·placeholder
  border: '#9d9d9d', // 로그인 입력창 테두리
  borderLight: '#b5b5b5', // 회원가입 입력창 테두리
  error: '#d93025',
  errorBackground: '#fdecea',
  success: '#007529',
  successBackground: '#e6f2ea',
  disabled: '#c8c8c8',
  optionText: '#4f4f4f',
  optionInactive: '#eaeaea',
  optionHint: '#979797',
  areaField: '#eeffed',
  areaPanel: '#d9f8d7',
  resultTitle: '#16261e',
  resultBody: '#596860',
  resultCard: '#f2f7f3',
  resultDivider: '#d8e9dc',
} as const;

export const Radius = {
  input: 10,
  inputSmall: 7,
  button: 10,
  pill: 1000,
} as const;

export const FontSize = {
  caption: 12,
  label: 14,
  body: 16,
  title: 24,
  logo: 30,
} as const;

// expo-font 등록명은 iOS에서도 사용할 수 있는 원본 PostScript 이름과 일치시킨다.
export const FontFamily = {
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  semiBold: 'Pretendard-SemiBold',
  logo: 'GmarketSansTTFBold',
} as const;

export const BrandFonts = {
  [FontFamily.regular]: require('../../assets/fonts/Pretendard-Regular.otf'),
  [FontFamily.medium]: require('../../assets/fonts/Pretendard-Medium.otf'),
  [FontFamily.semiBold]: require('../../assets/fonts/Pretendard-SemiBold.otf'),
  [FontFamily.logo]: require('../../assets/fonts/GmarketSansTTFBold.ttf'),
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 20,
  xl: 32,
  screenX: 32, // 화면 좌우 여백 (393 - 329) / 2
} as const;

// 긴 가격표도 넓은 웹 화면에서 모바일과 같은 열 너비로 읽을 수 있게 한다.
export const MobilePage = {
  flex: 1,
  width: '100%',
  maxWidth: process.env.EXPO_OS === 'web' ? 393 : 480,
  alignSelf: 'center',
  backgroundColor: Colors.white,
} as const;
