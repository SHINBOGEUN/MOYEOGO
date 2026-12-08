// Android Google Maps 키는 EAS 비밀값(환경 변수)에서 읽습니다.
module.exports = ({ config }) => {
  const googleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      googleMapsApiKey
        ? ['react-native-maps', { androidGoogleMapsApiKey: googleMapsApiKey }]
        : 'react-native-maps',
    ],
  };
};
