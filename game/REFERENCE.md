# Что удалось установить по APK

Исследована Android-версия Dragon Mania Legends 9.5.1a, код сборки 95121. Исходные пакеты сохранены локально в `references/archive/references/`. Данные ниже получены статически по файлам, без запуска игры и подключения к её сервисам.

## Состав поставки

| Файл | Наблюдение |
| --- | --- |
| `Dragon-Mania-Legends-9.5.1a-base.apk` | Пакет `com.gameloft.android.ANMP.GloftDOHM`, шесть DEX-файлов, минимальный Android API 32, целевой API 36. |
| `Dragon-Mania-Legends-9.5.1a-arm64.xapk` | Содержит базовый APK, `config.arm64_v8a.apk`, `config.mdpi.apk`, `main.apk`, иконку и `manifest.json`. SHA-256 вложенного базового пакета совпадает с отдельно лежащим APK. |
| `config.arm64_v8a.apk` внутри XAPK | 23 нативные библиотеки, включая `lib/arm64-v8a/libDML.so` (49 524 728 байт). |
| `main.apk` внутри XAPK | Игровые данные, включая `assets/Dragon.dat` с сигнатурой FWS, `assets/data.bud`, текстуры интерфейса и звуковой пакет. |

REA 6.10.1 прочитал из базового APK блоки подписей v2 и v3. В обоих указан один сертификат с полем `O=Gameloft` и отпечатком SHA-256 `2173a248e2b11f9760b9167f398b183c92816cf8fc74afd3c64b22eddf50481c`. Вычисленные дайджесты содержимого совпали с записанными в обоих блоках.

Манифест базового APK запрашивает `android.permission.INTERNET`, `com.android.vending.BILLING` и `com.google.android.gms.permission.AD_ID`. В архиве присутствуют метаданные `billing.properties` и `play-services-ads.properties`.

## Движок Android-версии

В ARM64-библиотеке `libDML.so` есть прямые признаки **Glitch Engine** как движка сцены и графики. Внутри распакованного ELF-файла на смещении 1 971 950 байт находится диагностическая строка `Glitch Engine version `. С ней согласуются имена `glitch::scene::CBatchSceneNode`, `glitch::video::CMaterialRendererManager`, `Modules\glitch\AnimationBlender.cpp` и `Modules\glitch\DragonPortraitHelper.cpp`. Вместе они связывают Glitch со сценой, материалами, анимацией и портретами драконов в этой сборке.

У интерфейса есть отдельный компонент **NoesisGUI**. В таблице зависимостей `DT_NEEDED` у `libDML.so` указана `libNoesis.so`, в таблице динамических символов присутствуют `Noesis::GUI::LoadXaml` и `Noesis::GUI::CreateView`. В игровых данных есть `assets/data_noesis.bud`, а в нативной библиотеке встречается `DML.GlitchToNoesisTransformConverter`. Отдельно сохранились материалы SWF, включая `assets/Dragon.dat`. Точное распределение экранов между этими технологиями не установлено.

Та же таблица ELF содержит `libGLESv2.so`, `libEGL.so` и `libOpenSLES.so`, среди символов есть `glCreateShader` и `glLinkProgram`. Это подтверждает зависимости от графического и звукового API Android. Числовые версии Glitch и NoesisGUI в этой сборке и границы ответственности Glitch за игровую логику остаются неизвестны.

Таблицы исходной библиотеки можно независимо проверить командами `llvm-readelf --dynamic libDML.so` и `llvm-readelf --dyn-syms --demangle --wide libDML.so` после чтения вложенного ARM64 APK.

## Какие механики видны в данных

| Механика | Откуда следует |
| --- | --- |
| Разведение и вылупление | В `Dragon.dat` есть `com.gameloft.dragon.BreedSelection`, `Button_Hatch` и `hatchProgress`. В `libDML.so` встречаются `BREED_WITH_ELEMENT_TYPES` и `HATCHING_DONE`. |
| Среда обитания и сбор золота | В `Dragon.dat` есть `HabitatInfoPopup`, в `libDML.so` — `HABITAT_CAPACITY` и `MessageCollectGoldFromHabitat.cpp`. |
| Урожай и кормление | В `Dragon.dat` встречаются `Button_Harvest` и `btnFeedDragon`, в `libDML.so` — `FeedDragonState`. |
| Арена, кампания и автобой | В `Dragon.dat` есть `Arena_PreFight`, `Arena_Opponent_465` и `SoftTuto_AutoBattle_UPD22.png`. В `libDML.so` есть `autoBattleUsed` и `CampaignSaveData.cpp`. |
| Эффекты стихий | В `Dragon.dat` есть `ELEMENT_BONUS` и `Icon_Element_Earth_38`, в `libDML.so` — `ELEMENT_IMMUNITY`. |

Эти признаки подтверждают наличие соответствующих игровых действий и экранов. Точные коэффициенты урона, вероятности наследования, правила подбора соперника и распределение вычислений между клиентом и сервером по ним установить нельзя. Баланс и поведение NPC в самостоятельной игре задаются её собственными правилами.

В `libDML.so` есть отдельные имена `_breed_time`, `_hatch_time`, `nextBreedTimeForDragonType` и `nextHatchTimeForDragonType`. В справке Gameloft описаны ожидание в логове разведения и отдельный этап вылупления в питомнике. Базовую длительность для конкретных видов по этим строкам определить нельзя. [Справка Gameloft о логове и питомнике](https://gameloft.helpshift.com/hc/en/13-dragon-mania-legends/faq/2756-the-breeding-den-and-hatchery-screens-look-different-what-has-changed/)

Gameloft описывает две обычные формы дракона, детскую и взрослую. По данным DML Wiki, переход происходит на 4-м уровне. В «Драконьем атласе» между ними есть подростковая стадия. В версии 1.7 она занимает уровни 6–10, а взрослый облик открывается на 11-м. Яйцо занимает инкубатор до начала взросления. [Справка Gameloft о формах](https://gameloft.helpshift.com/hc/en/13-dragon-mania-legends/faq/863-how-do-i-use-the-fountain-of-youth-to-turn-adult-dragons-into-babies/) · [Уровни в DML Wiki](https://www.dragon-mania-legends.wiki/wiki/Dragon_Leveling)

В референсе могут одновременно жить несколько драконов одного вида. Gameloft упоминает отдельные действия с повторными особями, а DML Wiki описывает получение повторного яйца при разведении. Отсюда в «Драконьем атласе» отдельный учёт особей одного вида. Правила наследования и курсы ускорений определены для экономики нашего острова. [Справка Gameloft о повторных драконах](https://gameloft.helpshift.com/hc/en/13-dragon-mania-legends/faq/877-why-can-t-i-ascend-my-dragon/) · [Повторы в DML Wiki](https://www.dragon-mania-legends.wiki/wiki/Duplicates)

## Остров на официальных кадрах

В галерее Gameloft SE остров показан сверху под углом. Видны крыши и боковые стены строений, тропы между небольшими площадками, скалистая кромка, пляж и причал. Деревья чередуются с открытыми участками. Этот ракурс можно воспроизвести визуально, но по одному изображению нельзя измерить углы камеры или определить её математическую проекцию. [Кадр с островом](https://play-lh.googleusercontent.com/v4o0XmQkkilTbmUMv1HrzSye_hPa9aK3h_teazcwus-m2dNmBXUaNQJA7mN1Ox0yu_nvM30lBdblt7xmRIzp6Tk=w526-h296)

На другом кадре та же местность показана с интерфейсом. Счётчики валют расположены сверху, кнопки занимают края экрана, а значки золотых монет появляются непосредственно над постройками. Галерея обновляется отдельно от локальных файлов, номер сборки на кадрах не указан. [Кадр острова с интерфейсом](https://play-lh.googleusercontent.com/26STP7tFttJjWnWERCyliJC8oKXwutWlnL7BNTDLfHYSDkrbD0hUvmh3IV4KDhiQDGyKkKQwIvpAV8RI_ruORQ=w526-h296) · [Галерея Gameloft SE в Google Play](https://play.google.com/store/apps/details?id=com.gameloft.android.ANMP.GloftDOHM)

Gameloft описывает вольеры стихий, фермы, питомники и тренировочные центры как отдельные сооружения на острове. [Описание острова от разработчика](https://www.gameloft.com/blog/players/the-dragon-training-game-for-maniacs)

## Как проверить

Проверка из корня проекта в PowerShell использует npm и Android SDK Build Tools 36.0.0. Первая команда с npm загружает указанную версию REA при отсутствии в кэше. [Документация REA](https://github.com/morluto/rea/blob/main/docs/apk-signature.md)

```powershell
$original = '.\references\archive\references\Dragon-Mania-Legends-9.5.1a-base.apk'
Get-FileHash -LiteralPath $original, '.\references\archive\references\Dragon-Mania-Legends-9.5.1a-arm64.xapk'
npm exec --yes --ignore-scripts --omit=optional --package=rea-agents@6.10.1 -- rea inspect-apk-signature $original --json
& "$env:LOCALAPPDATA\Android\Sdk\build-tools\36.0.0\aapt.exe" dump badging $original
```

Для проверки игровых признаков откройте XAPK через ZIP-читалку и прочитайте вложенные `main.apk` и `config.arm64_v8a.apk` тем же способом. Указанные идентификаторы находятся простым поиском ASCII-строк в `assets/Dragon.dat` и `lib/arm64-v8a/libDML.so`.

| Исходный файл | SHA-256 |
| --- | --- |
| Базовый APK | `7ed544c2aaf29c2e7b34dfc0371c867e3c6750d002c0a0a379bb865cca20be2c` |
| XAPK | `1fbb7a79f1783d6bcf294181067fd39ddbf652bde145ed2a428ed60481c2cade` |
