// app.json 설정을 그대로 받고, Android Google Maps 키만 EAS 비밀값(환경 변수)에서 주입합니다.
// 키 값은 저장소에 넣지 않습니다. 값이 없으면 키 항목을 넣지 않습니다.
module.exports = ({ config }) => {
  const googleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  if (!googleMapsApiKey) return config;
  return {
    ...config,
    android: {
      ...config.android,
      config: {
        ...(config.android && config.android.config),
        googleMaps: { apiKey: googleMapsApiKey },
      },
    },
  };
};
