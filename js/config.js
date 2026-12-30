/* =====================================================================
   Savenergy – הגדרות. זה הקובץ היחיד שצריך לערוך.
   ===================================================================== */
window.CONFIG = {
  /* כתובת מסד הנתונים של Firebase Realtime Database (ראו README).
     כשהשדה ריק המשחק עובד במצב "מקומי": הסנכרון לדף המדריך עובד רק
     בין לשוניות באותו מכשיר – מתאים לבדיקה בלבד. */
  FIREBASE_DB_URL: 'https://savenergy-68821-default-rtdb.europe-west1.firebasedatabase.app',

  /* שאלון הסיום ב-Google Forms: הטופס שמוצג לקבוצות בתוך המשחק (הקישור הציבורי, /d/e/), והקישור לתשובות בדף המדריך */
  FORM_URL: 'https://docs.google.com/forms/d/e/1FAIpQLSesOMWjCTR0hw5iufxVBdi4sHBOtu0e2kcOg6_NaFPmRxBV7w/viewform',
  FORM_ANSWERS_URL: 'https://docs.google.com/forms/d/1nJqMdIwcENWbPU_BaJ8z6DRRIydDGpwPc1cmG6Pd7fo/edit#responses',

  TEACHER_PIN: '1234',     // כניסה לדף המדריך
  BUDGET: 4200,            // שטרות לכל קבוצה: 35×100 + 14×50
  GROUPS: 8,               // כמה כפתורי קבוצות להציג (עד 16)
  MAX_DAMAGE: 5            // קנייה שתביא את הזיהום ל-5 ומעלה נחסמת
};
