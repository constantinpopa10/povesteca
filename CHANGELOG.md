# NoutÄƒÈ›i

Toate schimbÄƒrile din Povesteca, cele mai noi primele. AceeaÈ™i listÄƒ apare Ã®n aplicaÈ›ie, la â€žNoutÄƒÈ›iâ€, Ã®n subsolul paginii. Versiunea Ã®n englezÄƒ e Ã®n [CHANGELOG.en.md](CHANGELOG.en.md).

## [1.75.13-cli.33] - 2026-12-19

### Changed
- Timpul maxim pentru o imagine ComfyUI nu mai are o limită: poți seta orice valoare în secunde, de la 1 în sus.

## [1.75.13-cli.32] - 2026-12-19

### Added
- ÃŽn Administrare poÈ›i dezactiva rafinarea Ã®n douÄƒ treceri pentru imaginile FLUX din ComfyUI, ca sÄƒ le generezi mai repede.

## [1.75.13-cli.31] - 2026-12-19

### Added
- ÃŽn Administrare poÈ›i seta timpul maxim pentru o imagine ComfyUI (30â€“3600 de secunde), util la rezoluÈ›ii mari.

## [1.75.13-cli.30] - 2026-12-18

### Changed
- FLUX revine la varianta Q4_K_S a modelului: pe plÄƒci cu 11 GB de memorie video, varianta Q5 Ã®ncÄƒlcea memoria È™i Ã®ncerca generarea de peste 10 ori mai lent. RÄƒmÃ¢n paÈ™ii dublaÈ›i, rafinarea Ã®n douÄƒ treceri È™i setÄƒrile de sampler È™i scheduler din Administrare.

## [1.75.13-cli.29] - 2026-12-18

### Changed
- ÃŽn Administrare poÈ›i alege samplerul È™i schedulerul pentru imaginile generate cu ComfyUI.
- FLUX foloseÈ™te modelul Q5: deseneazÄƒ mai Ã®ntÃ¢i panoul, apoi Ã®l mÄƒreÈ™te È™i Ã®l rafineazÄƒ Ã®ntr-o a doua trecere.

## [1.75.13-cli.28] - 2026-12-18

### Changed
- IlustraÈ›iile primesc acum descrierea scenei Ã®n englezÄƒ, pentru ca modelul de imagini sÄƒ nu mai primeascÄƒ text Ã®n romÃ¢nÄƒ.

## [1.75.13-cli.27] - 2026-12-18

### Fixed
- DupÄƒ repornirea ComfyUI, lista de modele È™i previzualizarea din Administrare funcÈ›ioneazÄƒ din nou fÄƒrÄƒ sÄƒ reporneÈ™ti Povesteca.

## [1.75.13-cli.26] - 2026-12-18

### Added
- PoÈ›i alege FLUX.1 Schnell pentru ilustraÈ›iile benzilor desenate dacÄƒ ai instalat modelul È™i fiÈ™ierele necesare Ã®n ComfyUI.

## [1.75.13-cli.25] - 2026-12-19

### Fixed
- IlustraÈ›iile generate prin ComfyUI apar acum Ã®n panouri: imaginile erau salvate greÈ™it Ã®n fiÈ™ierul de stare È™i nu se afiÈ™au.

## [1.75.13-cli.24] - 2026-12-19

### Added
- Benzile desenate pot fi generate acum È™i local, prin ComfyUI instalat pe calculator (provider â€žComfyUI (local)â€ Ã®n Administrare).

## [1.75.13-cli.23] - 2026-12-18

### Changed
- Cititorul de benzi desenate aratÄƒ tokenii consumaÈ›i de modelul de text È™i costul calculat la preÈ›ul API, iar ilustraÈ›iile Pollinations aratÄƒ preÈ›ul real Ã®n Pollen Ã®n locul etichetei greÈ™ite â€žGratuitâ€.

### Fixed
- Selectorul â€žTonul poveÈ™tiiâ€ foloseÈ™te din nou tonul implicit ales Ã®n Administrare la generarea unei benzi desenate noi; tonul comicului salvat rÄƒmÃ¢ne doar marcajul bifat din listÄƒ.

## [1.75.13-cli.22] - 2026-12-18

### Added
- La o bandÄƒ desenatÄƒ generatÄƒ, tonul cu care a fost fÄƒcutÄƒ apare bifat Ã®n lista â€žTonul poveÈ™tiiâ€.
- Cititorul de benzi desenate aratÄƒ ce model a scris textul È™i ce model a desenat ilustraÈ›iile, cum este plÄƒtit fiecare (Ã®n abonament, gratuit sau per imagine) È™i cÃ¢t a durat generarea Ã®n total. Detaliile se salveazÄƒ odatÄƒ cu banda desenatÄƒ.

## [1.75.13-cli.21] - 2026-12-18

### Added
- ÃŽn administrare, opÈ›iunea â€žCorectura È™i tonul, Ã®ntr-un singur pasâ€ face corectura textului odatÄƒ cu rescrierea tonului, fÄƒrÄƒ cereri separate. Este opritÄƒ implicit. CÃ¢nd este pornitÄƒ, banda desenatÄƒ se genereazÄƒ mai repede, dar textul poate ieÈ™i puÈ›in diferit.

## [1.75.13-cli.20] - 2026-12-18

### Fixed
- Sunetul videoclipului este cerut explicit la fiecare provider È™i model oferit acolo unde API-ul permite: Pollinations, MiniMax È™i modelele Cloudflare Vidu, Veo, FLUX È™i LTX trimit comutatorul de sunet Ã®n cerere.
- Modelele Cloudflare MiniMax (H3, H3 Highspeed, H3 Lite, H3 Max) nu mai sunt oferite, deoarece cererea lor nu are comutator de sunet, iar documentaÈ›ia Cloudflare nu confirmÄƒ cÄƒ videoclipul are sunet.
- Modelele la care sunetul nu poate fi cerut prin API, dar documentaÈ›ia furnizorului spune cÄƒ videoclipul vine implicit cu pistÄƒ audio (Grok Imagine Video la Cloudflare È™i la EdenAI), sunt marcate Ã®n administrare È™i Ã®n fereastra de generare ca avÃ¢nd sunet din model.
- Un model salvat Ã®n setÄƒri care nu mai este oferit este refuzat la estimare È™i la generare, Ã®n loc sÄƒ fie apelat fÄƒrÄƒ sunet.

## [1.75.13-cli.19] - 2026-12-18

### Changed
- ÃŽn administrare, maximul de pagini pe care Ã®l poate alege un utilizator, numÄƒrul de pagini implicit È™i numÄƒrul de panouri pe paginÄƒ se scriu direct, nu se mai aleg dintr-o listÄƒ. Valorile acceptate rÄƒmÃ¢n aceleaÈ™i: maximul cel mult 50, numÄƒrul implicit cel mult maximul, iar panourile Ã®ntre 1 È™i 12.
- ÃŽn fereastra de generare a benzii desenate, numÄƒrul de pagini se scrie direct, Ã®ntre 1 È™i maximul setat Ã®n administrare.
- O valoare greÈ™itÄƒ nu se salveazÄƒ È™i nu porneÈ™te generarea; aplicaÈ›ia aratÄƒ ce numÄƒr trebuie scris.

## [1.75.13-cli.18] - 2026-12-18

### Added
- Butonul â€žVideoclipâ€ apare lÃ¢ngÄƒ â€žBenzi desenateâ€ pe pagina poveÈ™tii È™i a Ã®nregistrÄƒrii, dupÄƒ ce povestea a fost ascultatÄƒ pÃ¢nÄƒ la capÄƒt, cÃ¢nd setarea â€žAfiÈ™eazÄƒ activitÄƒÈ›ile Ã®nainte de ascultareâ€ este pornitÄƒ sau cÃ¢nd povestea are deja un videoclip salvat.
- ÃŽn fereastra videoclipului alegi unul dintre cele zece stiluri, vezi cÃ¢te clipuri vor fi generate È™i costul estimat, apoi confirmi. Generarea poate fi anulatÄƒ È™i reluatÄƒ, iar videoclipul poate fi regenerat sau È™ters.
- ÃŽn timpul generÄƒrii vezi etapa curentÄƒ, ce se aÈ™teaptÄƒ, Ã®ncercarea sau clipul la care se lucreazÄƒ È™i timpul scurs pe etapÄƒ È™i pe total.
- ÃŽn administrare, secÈ›iunea â€žVideoclipuri pentru poveÈ™tiâ€ permite alegerea providerului È™i a modelului text-to-video È™i a duratei totale, care este implicit de 5 secunde. Sunt oferite modele de la Pollinations, MiniMax, EdenAI È™i Cloudflare; Codex CLI È™i Antigravity CLI nu au modele text-to-video.
- Fiecare clip este cerut cu sunet, scenele sunt scrise de modelul de text pe baza transcrierii Ã®nregistrÄƒrii, iar videoclipul se salveazÄƒ pe server pentru fiecare stil Ã®n parte.

## [1.75.13-cli.17] - 2026-12-17

### Added
- ÃŽn timpul generÄƒrii unei benzi desenate, bara de progres aratÄƒ È™i ce se aÈ™teaptÄƒ (rÄƒspunsul modelului de text, imaginea, transcrierea sau rÄƒspunsul serverului), furnizorul È™i modelul folosite, timpul scurs pe etapa curentÄƒ È™i timpul scurs pe toatÄƒ generarea. Bara de progres È™i informaÈ›iile existente rÄƒmÃ¢n neschimbate.

## [1.75.13-cli.16] - 2026-12-17

### Fixed
- Benzile desenate cu mai multe pagini nu mai eÈ™ueazÄƒ cÃ¢nd modelul de text are nevoie de mai mult timp pentru un rÄƒspuns mai lung: cererea primeÈ™te timp Ã®n raport cu numÄƒrul de panouri, iar dacÄƒ tot depÄƒÈ™eÈ™te timpul, este reluatÄƒ cu mai mult timp Ã®n loc sÄƒ opreascÄƒ generarea.
- DacÄƒ o bandÄƒ cu alt numÄƒr de pagini tot nu poate fi generatÄƒ Ã®n timpul disponibil, mesajul spune cÄƒ generarea a durat prea mult pentru numÄƒrul de pagini ales È™i recomandÄƒ mai puÈ›ine pagini.

## [1.75.13-cli.15] - 2026-12-17

### Fixed
- Benzile desenate cu mai multe pagini nu mai eÈ™ueazÄƒ cÃ¢nd povestea are mai puÈ›ine momente decÃ¢t panourile cerute: modelul de text este rugat sÄƒ Ã®mpartÄƒ momentele existente Ã®n mai multe panouri, Ã®n loc sÄƒ refuze sau sÄƒ Ã®ntoarcÄƒ mai puÈ›ine panouri.
- DacÄƒ o bandÄƒ cu alt numÄƒr de pagini sau de panouri pe paginÄƒ tot nu poate fi generatÄƒ, mesajul spune acum cÄƒ povestea este prea scurtÄƒ pentru numÄƒrul de pagini ales È™i recomandÄƒ mai puÈ›ine pagini.

## [1.75.13-cli.14] - 2026-12-17

### Added
- ÃŽn administrare, o secÈ›iune nouÄƒ grupeazÄƒ setÄƒrile pentru benzile desenate: cÃ¢te pagini are implicit o bandÄƒ nouÄƒ, cÃ¢te panouri sunt pe fiecare paginÄƒ È™i maximul de pagini pe care Ã®l poate alege un utilizator la generare. Valorile implicite rÄƒmÃ¢n 4 pagini, 4 panouri pe paginÄƒ È™i maxim 20 de pagini.
- ÃŽn fereastra de generare a benzii desenate, utilizatorul poate alege cÃ¢te pagini vrea, Ã®ntre 1 È™i maximul setat Ã®n administrare. Benzile deja salvate rÄƒmÃ¢n neschimbate.

### Changed
- Setarea â€žAfiÈ™eazÄƒ activitÄƒÈ›ile Ã®nainte de ascultareâ€ se aflÄƒ acum Ã®n secÈ›iunea nouÄƒ; funcÈ›ionarea ei rÄƒmÃ¢ne aceeaÈ™i.

## [1.75.13-cli.13] - 2026-12-17

### Changed
- PoveÈ™tile care au deja cel puÈ›in o bandÄƒ desenatÄƒ generatÄƒ afiÈ™eazÄƒ butoanele pentru Ã®ntrebÄƒri È™i benzi desenate Ã®nainte de terminarea poveÈ™tii, indiferent de setarea â€žAfiÈ™eazÄƒ activitÄƒÈ›ile Ã®nainte de ascultareâ€ din administrare. Celelalte poveÈ™ti pÄƒstreazÄƒ comportamentul setÄƒrii.

## [1.75.13-cli.12] - 2026-12-17

### Added
- ÃŽn â€žBenzi desenateâ€, poveÈ™tile salvate sunt ordonate implicit de la cea mai recentÄƒ bandÄƒ generatÄƒ la cea mai veche. PoÈ›i alege È™i alte ordini: cele mai vechi sau cele mai noi, cele mai multe sau cele mai puÈ›ine stiluri generate, cele mai lungi sau cele mai scurte poveÈ™ti.

## [1.75.13-cli.11] - 2026-12-17

### Fixed
- ÃŽn â€žBenzi desenateâ€, cardul fiecÄƒrei poveÈ™ti afiÈ™eazÄƒ coperta realÄƒ a poveÈ™tii, exact cea pe care o vezi cÃ¢nd deschizi povestea; ilustraÈ›ia benzii rÄƒmÃ¢ne doar la poveÈ™tile fÄƒrÄƒ copertÄƒ.

## [1.75.13-cli.10] - 2026-12-17

### Fixed
- ÃŽn â€žBenzi desenateâ€, fiecare poveste salvatÄƒ afiÈ™eazÄƒ ilustraÈ›ia existentÄƒ din banda ei, aceeaÈ™i pe care o vezi cÃ¢nd o deschizi; poveÈ™tile fÄƒrÄƒ copertÄƒ Ã®n catalog nu mai rÄƒmÃ¢n cu iniÈ›iala.

## [1.75.13-cli.9] - 2026-12-17

### Added
- ÃŽn â€žBenzi desenateâ€, fiecare poveste salvatÄƒ afiÈ™eazÄƒ thumbnailul ei, luat din coperta care existÄƒ deja Ã®n catalog; poveÈ™tile fÄƒrÄƒ copertÄƒ pÄƒstreazÄƒ doar iniÈ›iala.

## [1.75.13-cli.8] - 2026-12-16

### Changed
- Codul sursÄƒ este sincronizat cu versiunea activÄƒ Ã®n producÈ›ie; implementarea poeticÄƒ din 1.75.14 nu este activÄƒ Ã®n aceastÄƒ versiune.
- DeepSeek are un buget de ieÈ™ire mai mare È™i afiÈ™eazÄƒ numÄƒrul de caractere de raÈ›ionament Ã®n diagnostic.

## [1.75.14] - 2026-12-15

### Fixed
- Pentru â€žPoeticâ€, fiecare text este scris separat È™i verificat; se corecteazÄƒ numai textele respinse. DacÄƒ poezia nu trece verificarea, banda anterioarÄƒ rÄƒmÃ¢ne neschimbatÄƒ È™i nu se genereazÄƒ ilustraÈ›ii noi.
- Modelul folosit pentru versuri poate fi configurat separat È™i este afiÈ™at lÃ¢ngÄƒ tonul â€žPoeticâ€.

## [1.75.13] - 2026-12-15

### Fixed
- Versurile sunt evaluate separat de un model AI, care explicÄƒ problemele de rimÄƒ È™i de exprimare.

## [1.75.12] - 2026-12-15

### Fixed
- Versurile fÄƒrÄƒ rimÄƒ sunt respinse; problemele de ton aratÄƒ panoul, textul È™i motivul Ã®n loguri.

## [1.75.11] - 2026-12-15

### Changed
- Tonul â€žPoeticâ€ scrie naraÈ›iunea È™i replicile Ã®n versuri cu rimÄƒ.

## [1.75.10] - 2026-12-15

### Changed
- Tonul este rescris Ã®n grupuri de cÃ¢te patru panouri, cu expresii comice verificate pentru fiecare caption È™i replicÄƒ, apoi urmeazÄƒ corectura finalÄƒ.

## [1.75.9] - 2026-12-15

### Changed
- O trecere finalÄƒ dedicatÄƒ rescrie fiecare caption È™i replicÄƒ Ã®n tonul ales È™i avertizeazÄƒ dacÄƒ nu poate termina.

## [1.75.8] - 2026-12-15

### Changed
- CerinÈ›a de ton apare dupÄƒ regulile de format È™i include un exemplu concret; corectura primeÈ™te È™i scena fiecÄƒrui panou.

## [1.75.7] - 2026-12-15

### Changed
- Tonul ales rescrie È™i replicile neutre, nu doar caption-urile; corectura verificÄƒ separat fiecare text fÄƒrÄƒ sÄƒ inventeze fapte.

## [1.75.6] - 2026-12-15

### Changed
- Un singur buton regenereazÄƒ povestea È™i toate ilustraÈ›iile Ã®n stilul È™i tonul alese; tonul se aplicÄƒ fiecÄƒrui text de panou È™i fiecÄƒrei replici.

## [1.75.5] - 2026-12-14

### Added
- La fiecare quiz cu 10/10 apare o ilustraÈ›ie nouÄƒ, creatÄƒ din Ã®ntrebÄƒri È™i rÄƒspunsurile corecte.

## [1.75.4] - 2026-12-14

### Fixed
- Transcrierea cautÄƒ subtitrÄƒri romÃ¢neÈ™ti Ã®n toate videoclipurile YouTube ale unei Ã®nregistrÄƒri.

## [1.75.3] - 2026-12-14

### Changed
- AplicaÈ›ia nu limiteazÄƒ numÄƒrul de cereri pentru transcrieri sau Ã®ntrebÄƒri; providerii pot aplica propriile cote.

## [1.75.2] - 2026-12-14

### Fixed
- Transcrierea cu Cloudflare foloseÈ™te adresa corectÄƒ a modelului.

## [1.75.1] - 2026-12-14

### Fixed
- ÃŽnregistrÄƒrile audio mari pot fi transcrise pe bucÄƒÈ›i pentru benzile desenate.

## [1.75.0] - 2026-12-13

### Added
- Administrarea este protejatÄƒ cu parolÄƒ, iar sesiunea poate fi Ã®nchisÄƒ din paginÄƒ.

## [1.74.1] - 2026-12-13

### Fixed
- Fiecare bandÄƒ desenatÄƒ salvatÄƒ are acum propriul card, iar butonul de vizualizare nu se mai repetÄƒ identic.

## [1.74.0] - 2026-12-13

### Added
- PoÈ›i ilustra banda desenatÄƒ Ã®n stilul â€žLumea realÄƒâ€, cu imagini generate care seamÄƒnÄƒ cu fotografii.

### Fixed
- Scenariul benzii desenate nu mai este pierdut dacÄƒ rÄƒspunsul corectorului este invalid.

## [1.73.0] - 2026-12-13

### Added
- Alege cÃ¢t de mult se Ã®ndepÄƒrteazÄƒ banda desenatÄƒ de poveste direct din fereastra de generare.
- ÃŽn Administrare poÈ›i alege nivelul implicit È™i variantele disponibile.

## [1.72.1] - 2026-12-13

### Fixed
- Benzile desenate pot pÄƒstra replicile scurte cÃ¢nd modelul scrie prea multe Ã®ntr-un panou.

## [1.72.0] - 2026-12-13

### Added
- Alege cÃ¢t de mult se poate Ã®ndepÄƒrta banda desenatÄƒ de poveste, pÃ¢nÄƒ la o poveste complet nouÄƒ.

### Changed
- IndicaÈ›ii vizuale mai precise pentru benzile desenate Ã®n stil Minecraft È™i Super Mario.

## [1.71.0] - 2026-12-13

### Added
- PoÈ›i ilustra banda desenatÄƒ Ã®n stil Minecraft sau Super Mario.

## [1.70.7] - 2026-12-12

### Fixed
- Scenariile de comic au mai mult spaÈ›iu de rÄƒspuns Ã®n MiniMax, iar reÃ®ncercÄƒrile precizeazÄƒ cÃ¢te panouri lipsesc.
- Stilul ales È™i scena apar acum la Ã®nceputul instrucÈ›iunilor pentru fiecare imagine, Ã®naintea fiÈ™ei de continuitate.

## [1.70.6] - 2026-12-11

### Fixed
- Prompturile vechi salvate pentru quizuri sunt actualizate la formatul actual cu zece Ã®ntrebÄƒri, fÄƒrÄƒ instrucÈ›iuni contradictorii.

## [1.70.5] - 2026-12-11

### Fixed
- Generarea quizurilor cu MiniMax-M3 nu mai consumÄƒ bugetul rÄƒspunsului cu raÈ›ionament Ã®nainte de a produce Ã®ntrebÄƒrile.

## [1.70.4] - 2026-12-11

### Fixed
- Promptul vizual salvat anterior este actualizat la instrucÈ›iunile noi pentru continuitatea personajelor, obiectelor È™i decorurilor.

## [1.70.3] - 2026-12-11

### Changed
- Continuitatea vizualÄƒ acoperÄƒ explicit È™i obiectele, decorurile È™i celelalte repere recurente, nu doar personajele.

## [1.70.2] - 2026-12-11

### Changed
- La fiecare lansare, versiunea nouÄƒ se instaleazÄƒ È™i se verificÄƒ pe serverul Povesteca de pe Blackview.

## [1.70.1] - 2026-12-11

### Changed
- InstrucÈ›iunile de ilustrare fixeazÄƒ mai clar trÄƒsÄƒturile personajelor recurente.
- ÃŽn Administrare poÈ›i dezactiva complet continuitatea vizualÄƒ È™i reveni la generarea anterioarÄƒ.

## [1.70.0] - 2026-12-11

### Added
- ÃŽn Administrare poÈ›i alege dimensiunea cerutÄƒ pentru imaginile fiecÄƒrui panou, de la 1024 Ã— 1024 pÃ¢nÄƒ la 256 Ã— 192 pixeli.
- Fiecare comic pÄƒstreazÄƒ o fiÈ™Äƒ vizualÄƒ comunÄƒ pentru personaje, locuri È™i obiecte; imaginile folosesc doar reperele vizibile Ã®n panou.

## [1.69.3] - 2026-12-11

### Fixed
- Pagina â€žBenzi desenateâ€ nu mai rÄƒmÃ¢ne blocatÄƒ la Ã®ncÄƒrcare cÃ¢nd afiÈ™eazÄƒ etichetele benzilor salvate.

## [1.69.2] - 2026-12-11

### Changed
- Scenariul comic trece printr-o cerere separatÄƒ de corecturÄƒ pentru toate caption-urile È™i replicile Ã®nainte de afiÈ™are.
- Selectorul tonului foloseÈ™te aceeaÈ™i dimensiune È™i aÈ™ezare ca selectorul stilului.
- Tonul ales influenÈ›eazÄƒ È™i atmosfera ilustraÈ›iilor; acum sunt zece tonuri.
- ÃŽn Administrare poÈ›i schimba ordinea tonurilor, tonul implicit È™i prompturile pentru text È™i imagini.

## [1.69.1] - 2026-12-11

### Changed
- Alegerea unui stil afiÈ™eazÄƒ banda salvatÄƒ È™i mostra fÄƒrÄƒ sÄƒ porneascÄƒ generarea; generarea Ã®ncepe doar la apÄƒsarea butonului dedicat.

## [1.69.0] - 2026-12-11

### Added
- PoÈ›i alege tonul poveÈ™tii: blÃ¢nd, amuzant, aventuros, misterios sau poetic; schimbarea rescrie textul È™i pÄƒstreazÄƒ ilustraÈ›iile existente.
- ÃŽn selectorul de stil vezi ce stiluri au deja o bandÄƒ salvatÄƒ.
- Din lista benzilor salvate poÈ›i porni din nou Ã®nregistrarea poveÈ™tii sau poÈ›i deschide banda.
- Fiecare poveste are zece Ã®ntrebÄƒri; dacÄƒ rÄƒspunzi corect la toate, primeÈ™ti o imagine surprizÄƒ.

### Changed
- PreferinÈ›ele pentru stilurile de comic se sincronizeazÄƒ Ã®ntre dispozitive.
- Modelul verificÄƒ gramatica È™i exprimarea fireascÄƒ Ã®n romÃ¢nÄƒ pentru fiecare panou.

## [1.68.7] - 2026-12-11

### Added
- PoÈ›i opri generarea unui comic aflat Ã®n curs; panourile deja create se pÄƒstreazÄƒ.
- Fiecare stil are un exemplu vizual Pollinations, afiÈ™at la rezoluÈ›ie completÄƒ lÃ¢ngÄƒ selector.

### Changed
- Imaginile comicurilor sunt servite separat È™i Ã®ncÄƒrcate doar pentru stilul È™i pagina afiÈ™ate. Comicurile salvate anterior sunt migrate automat, fÄƒrÄƒ sÄƒ le piardÄƒ.

## [1.68.6] - 2026-12-11

### Added
- PoÈ›i marca stilurile de comic preferate pentru fiecare poveste; acestea apar primele Ã®n selector.

## [1.68.5] - 2026-12-11

### Added
- ÃŽn selectorul comicurilor sunt disponibile Ã®ncÄƒ zece stiluri de ilustraÈ›ie.

## [1.68.4] - 2026-12-11

### Removed
- Am eliminat limita Povesteca de cinci comicuri pe orÄƒ. Se aplicÄƒ Ã®n continuare limitele providerilor.

## [1.68.3] - 2026-12-11

### Added
- Fiecare stil de comic se pÄƒstreazÄƒ separat; schimbarea stilului Ã®ncarcÄƒ banda salvatÄƒ sau o pregÄƒteÈ™te pe cea nouÄƒ.
- ÃŽn Administrare poÈ›i reordona È™i ascunde stilurile de comic.
- PoÈ›i alege Puter.js pentru generarea imaginilor.

### Fixed
- Generarea Ã®ntrebÄƒrilor cu NVIDIA primeÈ™te mai mulÈ›i tokeni È™i nu mai retrimite un rÄƒspuns gol.

## [1.68.2] - 2026-12-11

### Fixed
- Versiunea raportatÄƒ de serviciu se potriveÈ™te cu versiunea instalatÄƒ.

## [1.68.1] - 2026-12-11

### Fixed
- ReÃ®ncercarea quizurilor EdenAI porneÈ™te de la zero dupÄƒ rÄƒspunsuri tÄƒiate sau repetitive.

## [1.68.0] - 2026-12-11

### Added
- PoÈ›i alege EdenAI pentru text È™i modele cu intrare È™i ieÈ™ire gratuite.
- Comicul are 16 panouri, cÃ¢te 4 pe paginÄƒ.

## [1.67.0] - 2026-12-10

### Added
- PoÈ›i alege È™i modele suplimentare de imagini EdenAI, inclusiv Stable Diffusion XL gratuit.

## [1.66.11] - 2026-12-10

### Fixed
- Versiunea raportatÄƒ de serviciu se potriveÈ™te acum cu cea a aplicaÈ›iei.

## [1.66.10] - 2026-12-10

### Fixed
- Mesajele de eroare la generarea comic-urilor explicÄƒ limita Ã®ntÃ¢lnitÄƒ È™i ce poÈ›i face mai departe.

## [1.66.9] - 2026-12-10

### Changed
- Butoanele pentru Ã®ntrebÄƒri È™i benzi desenate folosesc acum acelaÈ™i stil vizual.

## [1.66.8] - 2026-12-10

### Added
- PoÈ›i alege unul dintre cele 10 stiluri de comic; fiecare schimbÄƒ indicaÈ›iile pentru text È™i ilustraÈ›ii.
- Stilul acuarelÄƒ pÄƒstreazÄƒ aspectul actual, iar la regenerare poÈ›i alege alt stil.
- ÃŽn Administrare poÈ›i modifica indicaÈ›iile pentru text È™i imagini ale fiecÄƒrui stil.

## [1.66.7] - 2026-12-10

### Fixed
- Promptul implicit al ilustraÈ›iilor prioritizeazÄƒ scena concretÄƒ È™i descrierea vizualÄƒ Ã®n englezÄƒ, nu titlul poveÈ™tii.
- Scenariile cer o descriere vizualÄƒ per panou, iar replicile care repetÄƒ caption-ul nu se mai afiÈ™eazÄƒ de douÄƒ ori.

## [1.66.6] - 2026-12-10

### Changed
- Scenariile de comic sunt acceptate cu orice numÄƒr rezonabil de pagini date de model È™i normalizate Ã®n 4 pagini ale aplicaÈ›iei, pÄƒstrÃ¢nd pÃ¢nÄƒ la 12 panouri Ã®n ordinea poveÈ™tii.
- Promptul cere acum direct lista de panouri, fÄƒrÄƒ paginare, iar ieÈ™irea veche cu `pages` rÄƒmÃ¢ne compatibilÄƒ.

## [1.66.5] - 2026-12-10

### Changed
- Diagnosticul comic-urilor aratÄƒ motivul exact pentru care JSON-ul a picat validarea, cu un extras limitat din rÄƒspuns.
- MiniMax primeÈ™te o limitÄƒ de ieÈ™ire mai mare prin parametrul actual `max_completion_tokens`.

## [1.66.4] - 2026-12-10

### Fixed
- Scenariile de comic folosesc ieÈ™ire MiniMax separatÄƒ de raÈ›ionament; pentru MiniMax-M3 raÈ›ionamentul este dezactivat, iar blocurile `<think>` sunt eliminate Ã®nainte de parsarea JSON-ului.

## [1.66.3] - 2026-12-10

### Fixed
- Generatorul de Ã®ntrebÄƒri ignorÄƒ blocurile `<think>` returnate de modelele MiniMax Ã®nainte sÄƒ parseze JSON-ul.

## [1.66.2] - 2026-12-10

### Added
- Loguri de diagnostic pentru erorile pregÄƒtirii Ã®ntrebÄƒrilor: rÄƒspunsul providerului, motivul respingerii È™i regulile de format Ã®ncÄƒlcate.

## [1.66.1] - 2026-12-10

### Changed
- PregÄƒtirea Ã®ntrebÄƒrilor reutilizeazÄƒ transcrierea salvatÄƒ È™i explicÄƒ mai clar erorile providerului text.

## [1.66.0] - 2026-12-10

### Changed
- Bara pentru â€žPovestea Ã®n imaginiâ€ aratÄƒ cererile de scenariu Ã®ncheiate È™i numÄƒrul real de imagini generate È™i rÄƒmase.

## [1.65.0] - 2026-12-10

### Added
- SetÄƒri Admin pentru providerul È™i modelul de transcriere audio: Whisper/ASR prin Cloudflare, EdenAI, Pollinations È™i MiniMax.
- Promptul pentru ilustraÈ›iile comic-urilor poate fi configurat Ã®n Administrare.
- Eliminat suportul pentru modelele È™i providerii Kimi/Moonshot È™i Z.AI/GLM din aplicaÈ›ie.

## [1.64.0] - 2026-12-10

### Added
- PoÈ›i folosi È™i modelele Kimi Code Plan È™i GLM Coding Plan pentru Ã®ntrebÄƒri, benzi desenate È™i testarea textului.

## [1.63.0] - 2026-12-10

### Added
- PoÈ›i alege separat providerul È™i modelul pentru text È™i pentru generarea imaginilor; sunt disponibile modele Kimi, MiniMax È™i GLM, precum È™i modele text-to-image MiniMax È™i GLM.
- ÃŽn Administrare poÈ›i testa conversaÈ›ional modelele text; conversaÈ›iile de test nu se salveazÄƒ.
- Butoanele pentru Ã®ntrebÄƒri È™i benzi desenate apar dupÄƒ terminarea poveÈ™tii ascultate. O setare Ã®n Administrare le poate afiÈ™a È™i Ã®nainte de redare.

## [1.62.0] - 2026-12-10

### Added
- ÃŽn Administrare poÈ›i configura timpul maxim pentru generarea textului È™i poÈ›i modifica separat prompturile pentru Ã®ntrebÄƒri È™i scenariul comic-ului.

## [1.61.0] - 2026-12-10
### Added
- PoÈ›i testa Ã®n administrare modelele de imagini cu prompt propriu; rezultatele testelor nu se salveazÄƒ.
- PoÈ›i scoate individual o Ã®nregistrare din â€žContinuÄƒ sÄƒ asculÈ›iâ€; ascultarea ei din nou o readuce Ã®n listÄƒ.

## [1.60.0] - 2026-12-10

### Added
- ÃŽn fereastra comic-ului, poÈ›i deschide logurile tehnice ale generÄƒrii: etapa, providerul, modelul, codul È™i Ã®ncercÄƒrile, fÄƒrÄƒ chei sau transcriere.

## [1.59.0] - 2026-12-10

### Added
- Selectorul de modele text include È™i Cloudflare, cu providerul afiÈ™at lÃ¢ngÄƒ fiecare model.
- Povestea Ã®n imagini poate fi regeneratÄƒ cu apeluri noi, iar imaginile generate pot fi È™terse separat, pÄƒstrÃ¢nd textul.

## [1.58.1] - 2026-12-10

### Fixed
- Transcrierile se salveazÄƒ pe server È™i pot fi refolosite de pe celelalte dispozitive.
- Mesajul de eroare al comic-ului identificÄƒ rÄƒspunsurile invalide ale modelului de text.

## [1.58.0] - 2026-12-10

### Added
- PoÈ›i alege modele text-to-image din EdenAI È™i PollinationsAI, pe lÃ¢ngÄƒ Cloudflare.

## [1.57.0] - 2026-12-10

### Added
- PoÈ›i vedea transcrierea completÄƒ folositÄƒ pentru o poveste; aceeaÈ™i transcriere temporarÄƒ este reutilizatÄƒ de comic È™i Ã®ntrebÄƒri.
- Benzile desenate È™i Ã®ntrebÄƒrile generate se pÄƒstreazÄƒ pe server È™i se reutilizeazÄƒ dupÄƒ reÃ®ncÄƒrcare.
- Meniurile de administrare folosesc cataloagele NVIDIA È™i Cloudflare pentru modelele text È™i imagine.

### Changed
- Mesajul despre transcriere din player poate fi Ã®nchis.

## [1.56.0] - 2026-12-10

### Added
- PoÈ›i configura modelele AI pentru text È™i imagini È™i numÄƒrul de reÃ®ncercÄƒri.

### Changed
- La benzi desenate, modelul Ã®ncearcÄƒ din nou sÄƒ creeze 12 panouri, apoi oferÄƒ o variantÄƒ mai scurtÄƒ; progresul se vede pe ecran.

## [1.55.0] - 2026-12-10

### Changed
- La cerere, Ã®ntrebÄƒrile È™i scenariul benzilor desenate se bazeazÄƒ pe transcrierea Ã®nregistrÄƒrii, nu pe rezumatul scurt.
- PoÈ›i porni transcrierea Ã®n timp ce asculÈ›i; subtitrÄƒrile publice YouTube È™i audio-ul accesibil sunt folosite la cerere, fÄƒrÄƒ a fi salvate pe disc.

## [1.54.0] - 2026-12-10

### Changed
- PoÈ›i Ã®ncerca sÄƒ creezi o bandÄƒ desenatÄƒ de pe pagina oricÄƒrei poveÈ™ti sau Ã®nregistrÄƒri, fÄƒrÄƒ sÄƒ aÈ™tepÈ›i finalul redÄƒrii.

## [1.53.1] - 2026-12-10

### Added
- Un buton separat pentru benzile desenate È™i poveÈ™tile pentru care le poÈ›i pregÄƒti.

## [1.53.0] - 2026-12-10

### Added
- DupÄƒ unele poveÈ™ti, poÈ›i cere o poveste Ã®n imagini generatÄƒ cu AI È™i o poÈ›i reciti de pe dispozitivele din reÈ›ea.

## [1.52.0] - 2026-12-09

### Added
- DupÄƒ poveste, poÈ›i cere trei Ã®ntrebÄƒri È™i o Ã®ntrebare deschisÄƒ, generate cu AI din rezumat pe serverul local configurat. RÄƒspunsurile rÄƒmÃ¢n pe dispozitiv.

## [1.51.1] - 2026-12-09

### Fixed
- Aparatul ales este evidenÈ›iat Ã®n timpul conectÄƒrii Cast, iar playerul preia mai repede redarea Cast pe celelalte dispozitive.

## [1.51.0] - 2026-12-09

### Added
- RedÄƒ poveÈ™tile pe Chromecast È™i controleazÄƒ de aici redarea, poziÈ›ia È™i volumul, chiar dupÄƒ reÃ®ncÄƒrcarea paginii.
- PÄƒstreazÄƒ povestea È™i poziÈ›ia dupÄƒ oprirea Cast, inclusiv pe alt dispozitiv; boxa activÄƒ este bifatÄƒ È™i Cast se poate opri direct.
- Pe serverul local, favoritele, istoricul È™i poziÈ›iile din poveÈ™ti se sincronizeazÄƒ Ã®ntre dispozitive.

## [1.50.2] - 2026-12-06

### Fixed
- Am reparat linkurile â€žDeschide sursaâ€ greÈ™ite sau nefuncÈ›ionale de la Arhiva deschisÄƒ Culturalia È™i de la opt colecÈ›ii (Culturalia, eTeatru, Arhiva Radio RomÃ¢nia È™i Itsy Bitsy).

## [1.50.1] - 2026-12-06

### Fixed
- DacÄƒ serviciul de voturi dÄƒ o eroare internÄƒ, aplicaÈ›ia anunÈ›Äƒ acum cÄƒ voturile nu merg temporar, Ã®n loc sÄƒ arate Ã®nregistrÄƒrile fÄƒrÄƒ niciun vot.

## [1.50.0] - 2026-12-06

### Added
- **PoveÈ™ti noi:** o poveste nouÄƒ (â€žCele douÄƒsprezece luni ale anuluiâ€) È™i douÄƒ spectacole noi de teatru radiofonic din 2026 de pe eTeatru (inclusiv noua montare â€žPrivighetoareaâ€ Ã®n regia lui Gavriil Pinte).

## [1.49.1] - 2026-12-06

### Changed
- Pe telefon, butonul de redare/pauzÄƒ È™i cele de `-15` / `+30` secunde stau acum centrate, viteza (`1Ã—`) la marginea stÃ¢ngÄƒ, iar â€žSurprinde-mÄƒ!â€ È™i â€žNoapte bunÄƒâ€ la marginea dreaptÄƒ.

## [1.49.0] - 2026-12-06

### Added
- Control de volum Ã®n player pe calculator: funcÈ›ioneazÄƒ la toate poveÈ™tile (inclusiv YouTube), È›ine minte nivelul ales È™i scade treptat odatÄƒ cu temporizatorul de somn.

### Changed
- Pe telefon, viteza de redare (`1Ã—`) a coborÃ¢t Ã®n stÃ¢nga lui `-15` secunde, iar â€žNoapte bunÄƒâ€ Ã®n dreapta butonului â€žSurprinde-mÄƒ!â€, lÄƒsÃ¢nd mai mult loc titlului.

## [1.48.0] - 2026-12-06

### Added
- **PoveÈ™ti noi:** 43 de poveÈ™ti È™i 81 de Ã®nregistrÄƒri noi din Discuri Electrecord digitizate, Biblioteca Maia Martin, PoveÈ™ti Audio Vinil, Arhiva Teatru Radiofonic, Teatru Radiofonic, Teatru pe Vinil È™i Ady Magdici (inclusiv â€žCosetteâ€, â€žNinigra È™i Aligruâ€, â€žCÄƒpitanul Dâ€™Artagnanâ€, â€žIarna pe uliÈ›Äƒâ€, â€žMagazinul cu jucÄƒriiâ€ È™i â€žSciÈ›ii È™i Darius Ã®mpÄƒratâ€).

### Changed
- Am adÄƒugat 74 de surse alternative (YouTube È™i Internet Archive) pe 68 de Ã®nregistrÄƒri deja aflate Ã®n catalog, am reunit 4 Ã®nregistrÄƒri dublate È™i am completat paginile de autori, regizori È™i actori cu legÄƒturi È™i portrete verificate.

## [1.47.6] - 2026-12-04

### Fixed
- Mesajul de redare È™i butoanele Ã®ncap pe acelaÈ™i rÃ¢nd la desktop. Pe telefon, butonul de deschidere la sursÄƒ ocupÄƒ mai puÈ›in loc.

## [1.47.5] - 2026-12-04

### Fixed
- CÃ¢nd o Ã®nregistrare nu porneÈ™te, playerul te Ã®ndeamnÄƒ sÄƒ Ã®ncerci mai tÃ¢rziu sau sÄƒ alegi altÄƒ poveste.

## [1.47.4] - 2026-12-02

### Changed
- ÃŽn â€žDespre proiectâ€, numÄƒrul de schimbÄƒri prin care a trecut proiectul e acum un link care deschide â€žNoutÄƒÈ›iâ€.

## [1.47.3] - 2026-12-02

### Removed
- **PoveÈ™ti scoase:** 106 Ã®nregistrÄƒri È™i 78 de poveÈ™ti rÄƒmase fÄƒrÄƒ nicio Ã®nregistrare. Au fost scoase complet sursele Teatrul Arlechino BraÈ™ov, Teatrul din Podul Meu, Teatrul de AnimaÈ›ie â€žPiticotâ€ Arad È™i PoveÈ™ti Tony Wolf (Silviu Popaescu); de la Teatrul Ariel au plecat â€žHabarnam È™i È˜tietotâ€, â€žBunica È™i CÄƒÈ›eluÈ™ul È˜chiopâ€ È™i â€žPoveÈ™tile adevÄƒrate ale lui È˜i - Terraâ€, iar de la Teatrul Colibri â€žPovestea ScufiÈ›ei RoÈ™iiâ€.

## [1.47.2] - 2026-12-02

### Changed
- Lista de personaje din ExploreazÄƒ nu mai aratÄƒ numele de una sau douÄƒ litere, care ocupau loc fÄƒrÄƒ sÄƒ ajute la gÄƒsirea unei poveÈ™ti.

## [1.47.1] - 2026-12-02

### Changed
- ÃŽn filtrele din ExploreazÄƒ, numele au la final doar numÄƒrul de poveÈ™ti sau Ã®nregistrÄƒri, fÄƒrÄƒ textul â€žpoveÈ™tiâ€ sau â€žÃ®nregistrÄƒriâ€, ca listele sÄƒ Ã®ncapÄƒ mai uÈ™or.

## [1.47.0] - 2026-12-02

### Changed
- PoveÈ™tile podcastului â€žPoveÈ™ti romÃ¢neÈ™tiâ€ de la Itsy Bitsy FM au acum o colecÈ›ie proprie Ã®n sursa Itsy Bitsy, iar canalul È™i podcastul apar sub o singurÄƒ sursÄƒ.
- ÃŽn ExploreazÄƒ, sortarea â€žLa Ã®ntÃ¢mplareâ€ amestecÄƒ separat poveÈ™tile È™i Ã®nregistrÄƒrile, iar filtrul pentru discuri È™i serii se numeÈ™te acum â€žColecÈ›ieâ€.
- PoveÈ™tile muzicale au trecut la genul â€žPovesteâ€ È™i la tipurile de producÈ›ie care li se potrivesc, aÈ™a cÄƒ opÈ›iunile â€žPoveste muzicalÄƒâ€ au dispÄƒrut din filtre.

### Fixed
- Listele de nume din filtrele ExploreazÄƒ nu mai lungesc pagina È™i se deschid Ã®n sus cÃ¢nd nu e loc dedesubt; bara lor de derulare nu mai Ã®nchide lista imediat.

## [1.46.0] - 2026-12-02

### Added
- **PoveÈ™ti noi:** 352 de poveÈ™ti È™i 451 de Ã®nregistrÄƒri din cinci podcasturi romÃ¢neÈ™ti pentru copii â€” *CufÄƒrul cu poveÈ™ti* (Alina Iga), *PoveÈ™ti din cÄƒsuÈ›a bunicilor* (Mariana Lucinschi), *PoveÈ™ti Pentru Suflet* (Adrian Nache), *Biblioteca MagicÄƒ* (Andreea Tincaba) È™i *PoveÈ™ti Tony Wolf* (Silviu Popaescu).

## [1.45.0] - 2026-12-02

### Added
- **PoveÈ™ti noi:** 23 de poveÈ™ti È™i 89 de Ã®nregistrÄƒri din arhivele Internet Archive (teatru radiofonic È™i poveÈ™ti clasice, inclusiv titluri de Mihai Tican Rumano, Victor Ion Popa È™i Nicolae Coban), Ã®mpreunÄƒ cu 33 de surse de rezervÄƒ adÄƒugate pe Ã®nregistrÄƒri existente.

## [1.44.0] - 2026-12-02

### Added
- **PoveÈ™ti noi:** 37 de poveÈ™ti È™i 44 de Ã®nregistrÄƒri din seria Radio RomÃ¢nia â€žA fost odatÄƒ ca niciodatÄƒâ€ de pe Culturalia (citite de Ion Caramitru, Mariana MihuÈ› È™i Victor Rebengiuc), fabula â€žBroasca È™i vacaâ€ Ã®n lectura lui Ion FinteÈ™teanu (1966) È™i 5 poveÈ™ti din seria â€žPoveÈ™ti romÃ¢neÈ™tiâ€ de Leon Magdan la Itsy Bitsy FM, alÄƒturi de colecÈ›ia â€žA fost odatÄƒ ca niciodatÄƒâ€ È™i 6 surse audio directe adÄƒugate pe Ã®nregistrÄƒri existente.

## [1.43.0] - 2026-12-01

### Added
- **PoveÈ™ti noi:** 118 poveÈ™ti È™i 162 de Ã®nregistrÄƒri de pe canalele oficiale a cinci teatre din RomÃ¢nia (Teatrul din Podul Meu, Teatrul â€žStela Popescuâ€ BucureÈ™ti, Teatrul â€žArielâ€ TÃ¢rgu MureÈ™, Teatrul Mic BucureÈ™ti È™i Teatrul de AnimaÈ›ie â€žPiticotâ€ Arad), alÄƒturi de patru colecÈ›ii noi (â€žOcolul PÄƒmÃ¢ntului Ã®n 80 de poveÈ™tiâ€, â€žPippi È˜oseÈ›icaâ€, â€žDin lumea celor care nu cuvÃ¢ntÄƒâ€ È™i â€žRecreaÈ›ia mareâ€), rezumate Ã®n romÃ¢nÄƒ È™i englezÄƒ È™i pagini Wikipedia È™i Goodreads pentru autori È™i actori.

## [1.42.0] - 2026-12-01

### Added
- **PoveÈ™ti noi:** 1.732 de poveÈ™ti È™i 1.795 de Ã®nregistrÄƒri din arhiva deschisÄƒ Radio RomÃ¢nia â€žNoapte bunÄƒ, copii!â€ de pe Culturalia (1959â€“2004), cu rezumate Ã®n romÃ¢nÄƒ È™i englezÄƒ, distribuÈ›ie È™i sursÄƒ audio directÄƒ, plus 13 linkuri Culturalia adÄƒugate la Ã®nregistrÄƒri existente È™i legÄƒturi noi spre Wikipedia È™i Goodreads pentru autori È™i actori.

## [1.41.10] - 2026-11-28

### Changed
- Site-ul numÄƒrÄƒ vizitele Ã®n mod anonim, fÄƒrÄƒ cookie-uri, ca sÄƒ È™tim cÃ¢te persoane ascultÄƒ poveÈ™tile.

## [1.41.9] - 2026-11-27

### Changed
- Cele 10 Ã®nregistrÄƒri din colecÈ›ia â€žPoveÈ™ti ascultÄƒtoareâ€ (Damian Victor Oancea) folosesc acum coperte generate automat Ã®n locul aceleiaÈ™i imagini de podcast.

## [1.41.8] - 2026-11-27

### Changed
- ÃŽn catalog intrÄƒ de acum doar Ã®nregistrÄƒri de cel puÈ›in 3 minute, regulÄƒ menÈ›ionatÄƒ È™i Ã®n pagina â€žDespre proiectâ€.

### Removed
- **PoveÈ™ti scoase:** au fost eliminate cele 88 de Ã®nregistrÄƒri sub 3 minute, Ã®mpreunÄƒ cu cele 74 de poveÈ™ti rÄƒmase fÄƒrÄƒ altÄƒ Ã®nregistrare È™i cu 3 colecÈ›ii golite (inclusiv primul volum â€žCutiuÈ›a cu poveÈ™tiâ€ È™i discul cu cele patru povestiri de Lev Tolstoi).

## [1.41.7] - 2026-11-27

### Changed
- Regulile din `AGENTS.md` È™i verificarea catalogului cer acum ca fiecare poveste nouÄƒ sÄƒ aibÄƒ un scurt rezumat Ã®n romÃ¢nÄƒ È™i englezÄƒ, documentat online sau din ascultarea Ã®nregistrÄƒrii audio.

## [1.41.6] - 2026-11-27

### Added
- Rezumate Ã®n romÃ¢nÄƒ È™i englezÄƒ, teme È™i personaje pentru cele 14 poveÈ™ti din catalog care nu aveau Ã®ncÄƒ descriere (poveÈ™tile de Petre CrÄƒciun de la Teatrul Evreiesc de Stat È™i lecturile de iarnÄƒ de la Teatrul Municipal Baia Mare).

### Changed
- Rezumatele, personajele È™i temele a 79 de poveÈ™ti din catalog au fost completate sau corectate dupÄƒ Ã®nregistrÄƒrile audio reale, Ã®nlocuind descrierile generale de producÈ›ie sau detaliile greÈ™ite.

## [1.41.5] - 2026-11-27

### Changed
- Regulile proiectului din `AGENTS.md` au fost actualizate cu regula pentru copertele generate automat cÃ¢nd cel puÈ›in 5 Ã®nregistrÄƒri Ã®mpart aceeaÈ™i imagine È™i cu publicarea implicitÄƒ direct pe `main`.

## [1.41.4] - 2026-11-27

### Changed
- Cele 5 Ã®nregistrÄƒri din Discuri Electrecord digitizate care Ã®mpÄƒrÈ›eau aceeaÈ™i copertÄƒ folosesc acum coperte generate automat pentru fiecare titlu.

## [1.41.3] - 2026-11-27

### Changed
- ÃŽnregistrÄƒrile din Arhiva Radio RomÃ¢nia, Radio Moldova È™i eTeatru care Ã®mpÄƒrÈ›eau aceeaÈ™i imagine Ã®ntre mai mult de 5 poveÈ™ti folosesc acum coperte generate automat pentru fiecare titlu.

## [1.41.2] - 2026-11-27

### Changed
- Domeniul oficial al aplicaÈ›iei a fost actualizat la povesteca.top.

## [1.41.1] - 2026-11-27

### Changed
- Textele de pe pagina â€žDespre proiectâ€ au fost rescrise mai curat, fÄƒrÄƒ linii de pauzÄƒ È™i etichete Ã®ngroÈ™ate Ã®n listÄƒ.

## [1.41.0] - 2026-11-27

### Added
- PaginÄƒ nouÄƒ â€žDespre proiectâ€, cu regulile catalogului, cum e construit È™i verificat proiectul, ce poÈ›i face Ã®n aplicaÈ›ie, ce date se pÄƒstreazÄƒ È™i secÈ›iunea de contact/feedback la final.

### Changed
- ÃŽn subsolul paginii, linkul de contact a fost Ã®nlocuit cu â€žDespre proiectâ€, iar rezumatul regulilor de la finalul paginii Surse a fost scos.

## [1.40.2] - 2026-11-27

### Fixed
- Refacerea legÄƒturii pentru â€žCavalerul jucÄƒriilorâ€ sub povestea â€žSpÄƒrgÄƒtorul de nuciâ€ È™i corectarea datelor despre muzicÄƒ, efecte sonore È™i legÄƒturilor Wikipedia È™i Goodreads pentru cÃ¢teva Ã®nregistrÄƒri È™i autori.

## [1.40.1] - 2026-11-27

### Fixed
- PoveÈ™tile din Ora MagicÄƒ au acum coperte generate pentru fiecare titlu.

## [1.40.0] - 2026-11-27

### Added
- La prima vizitÄƒ apare o fereastrÄƒ Ã®n care alegi vÃ¢rsta maximÄƒ a copilului, cu o scurtÄƒ explicaÈ›ie È™i numÄƒrul de poveÈ™ti È™i Ã®nregistrÄƒri ascunse pentru vÃ¢rsta aleasÄƒ.

## [1.39.0] - 2026-11-27

### Added
- **PoveÈ™ti noi:** 20 de basme clasice noi din podcastul â€žOra MagicÄƒâ€ (FraÈ›ii Grimm, Hans Christian Andersen È™i Ion CreangÄƒ), cu redare audio directÄƒ È™i sursÄƒ de rezervÄƒ YouTube.

### Fixed
- Completarea È™i corectarea informaÈ›iilor verificate audio (efecte sonore, muzicÄƒ, calitate, distribuÈ›ii È™i limite de redare) pentru Ã®nregistrÄƒrile YouTube din catalog.

## [1.38.0] - 2026-11-26

### Added
- È˜apte poveÈ™ti clasice au acum È™i versiunea cititÄƒ de Sonia Ã®n podcastul â€žOra MagicÄƒâ€, printre care â€žCei trei purceluÈ™iâ€ È™i â€žPunguÈ›a cu doi baniâ€.

## [1.37.1] - 2026-11-26

### Changed
- Am consemnat motivele pentru care cinci surse evaluate au fost lÄƒsate Ã®n afara catalogului.

## [1.37.0] - 2026-11-26

### Added
- **PoveÈ™ti noi:** 26 de poveÈ™ti terapeutice, fabule È™i basme clasice de pe canalul â€žHiKiddoâ€ (inclusiv lucrÄƒri de Ion CreangÄƒ, Hans Christian Andersen, FraÈ›ii Grimm, Esop, Anton Pann, George TopÃ®rceanu, Mihai Eminescu È™i Gabriela Chirobocia).

## [1.36.0] - 2026-11-26

### Added
- **PoveÈ™ti noi:** Ã®nregistrÄƒri È™i poveÈ™ti noi din colecÈ›iile â€žClopoÈ›elul Magicâ€, â€žPoveÈ™tile de vineri searaâ€ (Radio RomÃ¢nia ActualitÄƒÈ›i), â€žPoveÈ™tile Cristineiâ€, â€žMiniPoveÈ™tiâ€, â€žPoveÈ™ti cu Nektaâ€ È™i â€žSidonia DrÄƒguÈ™anuâ€.

### Changed
- PoveÈ™tile duplicate din â€žClopoÈ›elul Magicâ€ au fost unite Ã®ntr-o singurÄƒ Ã®nregistrare cu surse de rezervÄƒ, cu redarea directÄƒ pe primul loc.
- Mai multe informaÈ›ii verificate pentru poveÈ™ti È™i artiÈ™ti (distribuÈ›ii, durate, vÃ¢rste recomandate, legÄƒturi spre Wikipedia, Goodreads È™i portrete) È™i etichete noi pentru origini È™i teme.

### Fixed
- CorectÄƒri de diacritice, grafii unitare pentru autori È™i actori, ani de publicare, limite exacte de redare pentru Ã®nregistrÄƒrile Ã®mpÄƒrÈ›ite pe poveÈ™ti È™i estimÄƒri de vÃ¢rstÄƒ.

### Removed
- **PoveÈ™ti scoase:** canalul â€žPoveÈ™ti de adormit copiiiâ€ (Viorel Ionescu) È™i Ã®nregistrÄƒrile cu voci sintetice sau nepotrivite pentru copii pÃ¢nÄƒ la 10 ani.

## [1.35.0] - 2026-11-26

### Added
- **PoveÈ™ti noi:** â€žCreioanele colorateâ€ È™i â€žBunelul, iepurele È™i lupulâ€, din fonoteca Radio Moldova, pe Zuper.

## [1.34.0] - 2026-11-26

### Added
- **PoveÈ™ti noi:** â€žBroscoiul cel isteÈ›â€, â€žLupul È™i purceluÈ™ulâ€ È™i opt Ã®nregistrÄƒri de la ClopoÈ›elul Magic, printre care â€žMotanul Ã®ncÄƒlÈ›atâ€ È™i â€žSarea Ã®n bucateâ€ Ã®n regia lui Liviu SmÃ¢ntÃ¢nicÄƒ.

### Fixed
- Titlurile È™i numele lungi Ã®ncap Ã®n carduri È™i pe telefoane Ã®nguste.

## [1.33.2] - 2026-11-26

### Fixed
- Sanda Socoliuc È™i Vasile Socoliuc apar ca douÄƒ persoane, fiecare cu pagina ei, nu ca â€žSandaâ€ È™i â€žVasile Socoliucâ€. La fel Simona Vasiliu È™i Dan Vasiliu.

## [1.33.1] - 2026-11-26

### Fixed
- Pe telefon, titlul ferestrei â€žNoutÄƒÈ›iâ€ nu se mai rupe Ã®n interiorul cuvÃ¢ntului, iar numÄƒrul de schimbÄƒri nu mai iese din fereastrÄƒ.

## [1.33.0] - 2026-11-26

### Added
- **PoveÈ™ti noi:** 21 de poveÈ™ti È™i 32 de Ã®nregistrÄƒri din fonotecile Radio RomÃ¢nia È™i Radio Moldova È™i de la MiniPoveÈ™ti.

### Changed
- 10 Ã®nregistrÄƒri au Ã®ncÄƒ o adresÄƒ de redare pentru aceeaÈ™i montare.

### Removed
- **PoveÈ™ti scoase:** â€žOiÈ›a cea lacomÄƒâ€ a ieÈ™it din catalog deoarece bÄƒutura este Ã®n centrul poveÈ™tii.

## [1.32.7] - 2026-11-25

### Changed
- Prima paginÄƒ spune mai clar ce gÄƒseÈ™ti: poveÈ™ti audio de calitate, teatru radiofonic È™i alte poveÈ™ti jucate de actori, cu regie, muzicÄƒ sau efecte sonore.

## [1.32.6] - 2026-11-25

### Changed
- È˜i Ã®n player, butonul â€žla Ã®ntÃ¢mplareâ€ are fundalul discret de la â€žSurprinde-mÄƒ!â€.

## [1.32.5] - 2026-11-25

### Changed
- SetÄƒri: butonul â€žToateâ€ a dispÄƒrut; implicit e ales 10, care aratÄƒ toate poveÈ™tile. VÃ¢rstele 3 â€¦ 10 stau pe un singur rÃ¢nd, È™i pe telefon.
- â€žSurprinde-mÄƒ!â€ stÄƒ la capÄƒtul meniului, lÃ¢ngÄƒ SetÄƒri, cu un fundal discret, ca sÄƒ se deosebeascÄƒ de celelalte butoane.
- ÃŽnregistrÄƒrile fÄƒrÄƒ copertÄƒ primesc fiecare alt desen, chiar dacÄƒ sunt ale aceleiaÈ™i poveÈ™ti.
- Teatrul Gong: cele 67 de Ã®nregistrÄƒri â€žPoveÈ™ti È™optiteâ€ care repetau aceeaÈ™i pozÄƒ au acum fiecare desenul ei.

### Fixed
- Butoanele cu sursele unei Ã®nregistrÄƒri Ã®È™i È›in iconiÈ›a pe primul rÃ¢nd cÃ¢nd numele are douÄƒ rÃ¢nduri.
- Pe pagina unui disc, iconiÈ›a din faÈ›a sursei stÄƒ pe primul rÃ¢nd.
- Pe telefon, numele temelor din SetÄƒri au cel mult douÄƒ rÃ¢nduri.

## [1.32.4] - 2026-11-25

### Fixed
- Pe pagina unei Ã®nregistrÄƒri, â€žUnde se gÄƒseÈ™teâ€ stÄƒ la nivelul primei surse, iar pe telefon fiecare sursÄƒ are butonul de deschis Ã®n afarÄƒ pe acelaÈ™i rÃ¢nd.

## [1.32.3] - 2026-11-25

### Changed
- SetÄƒri: limba stÄƒ pe un singur rÃ¢nd, iar vÃ¢rstele (Toate, 3 â€¦ 10) Ã®ncap pe un rÃ¢nd pe calculator È™i pe tabletÄƒ. RÃ¢ndul cu ce ascunde vÃ¢rsta are litere mai mici È™i nu se mai rupe.

## [1.32.2] - 2026-11-25

### Fixed
- ÃŽn SetÄƒri, la o vÃ¢rstÄƒ care nu ascunde nimic (de exemplu 10 ani), scrie textul obiÈ™nuit, ca la â€žToateâ€.

## [1.32.1] - 2026-11-25

### Changed
- ÃŽn SetÄƒri, sub vÃ¢rsta maximÄƒ scrie cÃ¢te poveÈ™ti È™i Ã®nregistrÄƒri ascunde vÃ¢rsta aleasÄƒ.

### Fixed
- Pe calculator, butoanele playerului (pauzÄƒ, Ã®napoi, Ã®nainte, la Ã®ntÃ¢mplare) nu se mai mutÄƒ cÃ¢nd o Ã®nregistrare are mai multe surse sau cÃ¢nd merge temporizatorul. Pe ecrane mai Ã®nguste de 1100 px stau pe un rÃ¢nd al lor, cu bara de derulare Ã®ntreagÄƒ.
- Partea din dreapta a playerului nu mai iese din ecran la 900 px.
- Finalul paginii nu mai rÄƒmÃ¢ne sub player Ã®n nicio temÄƒ.
- â€ž618 ascunse de vÃ¢rsta aleasÄƒâ€, fÄƒrÄƒ â€ždeâ€ Ã®n plus.

## [1.32.0] - 2026-11-25

### Added
- Butonul â€žSetÄƒriâ€ (rotiÈ›a) Ã®nlocuieÈ™te butonul de teme: de acolo alegi limba, vÃ¢rsta maximÄƒ È™i tema.
- VÃ¢rsta maximÄƒ: poveÈ™tile pentru copii mai mari nu mai apar nicÄƒieri, nici Ã®n â€žSurprinde-mÄƒ!â€, nici Ã®n favorite sau Ã®n istoric. Pe rotiÈ›Äƒ apare vÃ¢rsta aleasÄƒ, iar sursele, discurile, oamenii È™i cÄƒutarea spun cÃ¢te Ã®nregistrÄƒri sunt ascunse.
- Un link spre o poveste ascunsÄƒ de vÃ¢rstÄƒ spune pentru ce vÃ¢rstÄƒ e È™i are butonul â€žAratÄƒ oricumâ€.
- Trei teme noi, cu o scenÄƒ 3D care se miÈ™cÄƒ Ã®n spatele paginii È™i rÄƒspunde la atingeri: Ie, Teatru de umbre È™i Radio cu lÄƒmpi.

### Removed
- Filtrul de vÃ¢rstÄƒ din ExploreazÄƒ; acum vÃ¢rsta se alege o singurÄƒ datÄƒ, Ã®n SetÄƒri.

## [1.31.2] - 2026-11-25

### Removed
- **PoveÈ™ti scoase:** cele patru poveÈ™ti de searÄƒ de la Radio ZalÄƒu (â€žMoÈ™ Nicolaeâ€, â€žBaba iarna intrÄƒ-n satâ€, â€žDe ce bradul e mereu verdeâ€ È™i â€žBroasca cea fermecatÄƒâ€) È™i cele cinci Ã®nregistrÄƒri ale sursei.
- Sursa â€žPoveÈ™tile de searÄƒ ale Radio ZalÄƒuâ€ a fost scoasÄƒ din catalog; â€žCenuÈ™Äƒreasaâ€ rÄƒmÃ¢ne cu celelalte Ã®nregistrÄƒri ale ei.

## [1.31.1] - 2026-11-25

### Changed
- CoperÈ›ile mari (Discogs, Libsyn, CloudFront, eteatru, SRR, Radio Moldova, Radio TÃ¢rgu MureÈ™, MiniPoveÈ™ti, PoveÈ™tile Cristinei) trec prin serviciul de redimensionare; coperÈ›ile de pe YouTube È™i Internet Archive È™i fotografiile oamenilor se Ã®ncarcÄƒ direct de la sursÄƒ.
- CoperÈ›ile apropiate de ecran Ã®ncep sÄƒ se Ã®ncarce mai devreme, ca sÄƒ nu aparÄƒ cu Ã®ntÃ¢rziere la derulare.
- Pagina deschide din timp conexiunea cÄƒtre serviciul de redimensionare.

## [1.31.0] - 2026-11-25

### Added
- **PoveÈ™ti noi:** 4 poveÈ™ti È™i 5 Ã®nregistrÄƒri de la PoveÈ™tile Cristinei (â€žMi-e dor de tineâ€ cu Florin CoÈ™uleÈ›, â€žÃŽn cÄƒutarea lui MoÈ™ Nicolaeâ€ cu Daniel NiÈ›oiu, â€žArmÄƒsarul nÄƒrÄƒvaÈ™â€ cu Florin Busuioc È™i â€žO girafÄƒ Ã®n spaÈ›iuâ€ Ã®n douÄƒ lecturi, cu Flaviu CriÈ™an È™i Teo Trandafir).
- Link de rezervÄƒ pe YouTube pentru â€žPovestea Pufosului Mititel ÃŽntunecatâ€ È™i legÄƒturi Wikipedia È™i Goodreads pentru Sorin MisirianÈ›u, Bianca MereuÈ›Äƒ È™i Serenela MureÈ™an.

### Fixed
- Am desprins â€žCÄƒlÄƒtorie Ã®n È›ara jucÄƒriilorâ€ (de Cristian Mitescu) Ã®ntr-o poveste proprie, Ã®n locul legÄƒrii greÈ™ite la â€žSpÄƒrgÄƒtorul de nuciâ€, È™i am completat creditele pentru 8 Ã®nregistrÄƒri din arhiva Culturalia.
- Am adÄƒugat etichetele romÃ¢neÈ™ti È™i englezeÈ™ti pentru originea â€žarmeanÄƒâ€ È™i pentru temele fÄƒrÄƒ traducere din catalog.

## [1.30.0] - 2026-11-25

### Added
- **PoveÈ™ti noi:** 27 de poveÈ™ti È™i 47 de Ã®nregistrÄƒri din cinci surse noi: poveÈ™tile Sidoniei DrÄƒguÈ™anu citite la radio de Rodica Mandache, seria â€žPoveÈ™tile de vineri searaâ€ a Radio RomÃ¢nia ActualitÄƒÈ›i, poveÈ™tile originale spuse de actorul Viorel Ionescu, basmele Nektei Ioana Dedu È™i poveÈ™tile de searÄƒ ale Radio ZalÄƒu.
- Portrete È™i legÄƒturi Wikipedia pentru Clara Cernat È™i Gabriela DancÄƒu, plus credite pentru vocile noilor Ã®nregistrÄƒri.

### Changed
- Am ascultat Ã®nregistrÄƒrile noi È™i am notat vÃ¢rsta, personajele, atmosfera È™i calitatea fiecÄƒreia. Cele de la Radio RomÃ¢nia ActualitÄƒÈ›i se ascultÄƒ direct din arhiva radio, iar restul din YouTube.

## [1.29.0] - 2026-11-25

### Changed
- CoperÈ›ile È™i fotografiile se Ã®ncarcÄƒ mult mai rapid: sunt redimensionate Ã®nainte sÄƒ ajungÄƒ Ã®n paginÄƒ È™i se descarcÄƒ numai cele de lÃ¢ngÄƒ ecran, nu tot raftul.
- Paginile de poveste È™i de Ã®nregistrare apar imediat; rezumatul, distribuÈ›ia È™i fotografiile se completeazÄƒ imediat dupÄƒ.
- Catalogul se Ã®ncarcÄƒ asincron, iar rezumatele vin doar Ã®n limba Ã®n care citeÈ™ti.
- CÄƒutarea porneÈ™te dupÄƒ ce te opreÈ™ti din tastat È™i rÄƒspunde mai repede; listele lungi de filtre nu mai sunt sortate pe telefon.
- Fonturile au fost tÄƒiate la literele folosite, ca sÄƒ se descarce mai puÈ›in.
- Fluxurile Radio Moldova folosesc o versiune mai micÄƒ a playerului HLS.
- Copertele È™i fotografiile trec prin `wsrv.nl` pentru redimensionare; Povesteca nu pÄƒstreazÄƒ nicio copie, iar README explicÄƒ ce date pleacÄƒ acolo.

### Added
- `robots.txt` È™i `sitemap.xml` pentru motoarele de cÄƒutare.
- PrevizualizÄƒrile linkurilor au acum adresa completÄƒ a imaginii.

## [1.28.0] - 2026-11-25

### Added
- ÃŽnregistrÄƒrile fÄƒrÄƒ pozÄƒ au acum o copertÄƒ desenatÄƒ pe loc, cu titlul poveÈ™tii pe ea: dealuri, raze, valuri, curcubee, cer de noapte È™i alte desene, Ã®n culori care se potrivesc Ã®ntre ele. La fiecare vizitÄƒ desenele sunt altele.

## [1.27.0] - 2026-11-25

### Added
- **PoveÈ™ti noi:** 28 de poveÈ™ti de la Radio RomÃ¢nia TÃ¢rgu MureÈ™, Culturalia, MiniPoveÈ™ti È™i PoveÈ™tile Cristinei, plus cÃ¢te o montare nouÄƒ pentru â€žLupul PÃ¢rcÄƒlabâ€ È™i â€žSpÄƒrgÄƒtorul de nuciâ€.

### Fixed
- Am corectat derularea orizontalÄƒ din tema Cosmos pe telefoanele Ã®nguste.

## [1.26.0] - 2026-11-25

### Added
- **PoveÈ™ti noi:** 6 poveÈ™ti È™i 8 Ã®nregistrÄƒri noi de la Teatrul Evreiesc de Stat (â€žMÄƒrÈ›iÈ™orâ€ de Sadoveanu, â€žPapagalulâ€ de Isaac Bashevis Singer, â€žUrsul pÄƒcÄƒlit de vulpeâ€ È™i o a doua lecturÄƒ a â€žPoveÈ™tii jucÄƒuÈ™eâ€) È™i Teatrul Municipal Baia Mare (â€žPolul Nordâ€ de Marin Sorescu, â€žPoveste de CrÄƒciunâ€ dupÄƒ Florence Holbrook, â€žAtelierul de jucÄƒrii al lui MoÈ™ CrÄƒciunâ€ È™i â€žMickey Mouse È™i corespondenÈ›a de CrÄƒciunâ€).
- Linkuri Wikipedia, Goodreads È™i portrete noi pentru autorii Isaac Bashevis Singer, Marin Sorescu È™i Florence Holbrook.

### Fixed
- Verificare completÄƒ pe YouTube pentru toate cele 741 de linkuri din catalog: au fost scoase 5 linkuri secundare trunchiate, nepotrivite ca duratÄƒ sau ascunse, acolo unde existau alte surse complete, È™i au fost completate credite È™i ani verificaÈ›i pentru 4 Ã®nregistrÄƒri È™i 2 poveÈ™ti.

### Removed
- **PoveÈ™ti scoase:** â€žPovestea celor trei copÄƒceiâ€ (Itsy Bitsy) a fost eliminatÄƒ, fiind o adaptare cu temÄƒ religioasÄƒ creÈ™tinÄƒ.

## [1.25.5] - 2026-11-25

### Changed
- Am verificat toate cele trei surse noi din 1.25.0 (Teatrul Evreiesc de Stat, Teatrul Arlechino BraÈ™ov È™i Teatrul Municipal Baia Mare) È™i am adÄƒugat legÄƒtura Goodreads pentru autorul Petre CrÄƒciun.

## [1.25.4] - 2026-11-25

### Changed
- Am verificat cele 40 de Ã®nregistrÄƒri adÄƒugate Ã®n 1.25.0 (toate respectÄƒ regulile catalogului È™i merg Ã®n player) È™i am completat rezumate, personaje, teme, ani, dispoziÈ›ii È™i vÃ¢rste pentru 18 dintre poveÈ™tile noi, plus legÄƒtura Wikipedia pentru â€žPasÄƒrea de aurâ€.

### Fixed
- Am scos din lista de legÄƒturi Wikipedia 11 poveÈ™ti eliminate anterior din catalog.

## [1.25.3] - 2026-11-25

### Added
- ÃŽn â€žNoutÄƒÈ›iâ€ e acum un buton care reÃ®ncarcÄƒ pagina, dacÄƒ lista nu s-a Ã®ncÄƒrcat.

### Fixed
- Pe telefoanele Ã®nguste, â€žNoutÄƒÈ›iâ€ nu mai iese din ecran Ã®n lateral.

## [1.25.2] - 2026-11-25

### Changed
- Nota de deasupra ferestrei YouTube spune acum cÄƒ poveÈ™tile se pun pe pauzÄƒ cÃ¢nd minimizezi aplicaÈ›ia È™i apare doar pe telefon È™i tabletÄƒ.

## [1.25.1] - 2026-11-25

### Added
- Deasupra ferestrei YouTube scrie acum cÄƒ poveÈ™tile de pe YouTube se opresc dacÄƒ ieÈ™i din aplicaÈ›ie.

## [1.25.0] - 2026-11-25

### Added
- **PoveÈ™ti noi:** 32 de poveÈ™ti È™i 40 de Ã®nregistrÄƒri din trei surse noi: â€žRegatul poveÈ™tilorâ€, poveÈ™ti de Petre CrÄƒciun citite de actorii Teatrului Evreiesc de Stat (Ã®ntre ei Maia Morgenstern), â€žO dupÄƒ-amiazÄƒ de povesteâ€ de la Teatrul Arlechino din BraÈ™ov È™i â€žPoveÈ™ti la gura sobeiâ€ de la Teatrul Municipal Baia Mare.

## [1.24.6] - 2026-11-24

### Fixed
- CÃ¢nd Ã®nchizi playerul, panoul de filtre din â€žExploreazÄƒâ€ coboarÄƒ din nou pÃ¢nÄƒ jos, fÄƒrÄƒ sÄƒ mai trebuiascÄƒ sÄƒ derulezi.

## [1.24.5] - 2026-11-24

### Fixed
- ÃŽn tema AbÈ›ibilduri, abÈ›ibildurile mari de pe rafturi nu mai au o bandÄƒ goalÄƒ sub text: poza creÈ™te cÃ¢t sÄƒ le umple.

## [1.24.4] - 2026-11-24

### Added
- La â€žNoutÄƒÈ›iâ€, versiunile care au scos poveÈ™ti din catalog au acum eticheta â€žPoveÈ™ti scoaseâ€, la fel cum cele cu poveÈ™ti noi au â€žPoveÈ™ti noiâ€.

### Fixed
- Pe calculator, cu playerul pornit, ultimele filtre din â€žExploreazÄƒâ€ nu mai rÄƒmÃ¢n ascunse sub player Ã®nainte sÄƒ derulezi pagina.

## [1.24.3] - 2026-11-24

### Fixed
- â€žDarul spiriduÈ™ilorâ€ are din nou pagina ei. E altÄƒ poveste a FraÈ›ilor Grimm decÃ¢t â€žSpiriduÈ™iiâ€ cu cizmarul.
- â€žZeii din Olimp â€“ Poseidonâ€ are distribuÈ›ia episodului, luatÄƒ de pe eTeatru, nu pe cea a Ã®ntregului serial.

## [1.24.2] - 2026-11-24

### Changed
- VÃ¢rstele, tipul producÈ›iei, efectele, muzica, temele, personajele È™i creditele au fost verificate È™i actualizate la sute de poveÈ™ti È™i Ã®nregistrÄƒri, ascultÃ¢nd Ã®nregistrÄƒrile È™i comparÃ¢ndu-le cu sursele.
- È˜ase poveÈ™ti care erau puse greÈ™it sub alt titlu au acum pagina lor, iar poveÈ™tile din Ã®nregistrÄƒrile cu mai multe poveÈ™ti pornesc È™i se opresc la momentul potrivit.

### Fixed
- DistribuÈ›ii corectate: â€žVulpea albÄƒâ€ are actorii ei, nu pe cei de la â€žOchii mameiâ€, iar la â€žFata din dafinâ€ povestitor e Dinu Ianculescu.

### Removed
- **PoveÈ™ti scoase:** Au fost scoase 129 de Ã®nregistrÄƒri care nu sunt poveÈ™ti pentru copii de pÃ¢nÄƒ la 10 ani: documentarele â€žRomÃ¢ni de povesteâ€ È™i â€žPatrimoniuâ€, biografii, lecÈ›ii educative, producÈ›ii pentru copii mai mari È™i dubluri.

## [1.24.1] - 2026-11-24

### Changed
- RegulÄƒ mai clarÄƒ: Ã®n catalog nu intrÄƒ Ã®nregistrÄƒri cu voci generate cu AI, nici mÄƒcar pentru un singur personaj dintr-o producÈ›ie cu actori.

## [1.24.0] - 2026-11-24

### Added
- La â€žNoutÄƒÈ›iâ€, lÃ¢ngÄƒ titlu scrie cÃ¢te schimbÄƒri s-au fÄƒcut pÃ¢nÄƒ acum Ã®n aplicaÈ›ie, de exemplu â€žNoutÄƒÈ›i (54 de schimbÄƒri)â€.

## [1.23.2] - 2026-11-24

### Fixed
- La â€žDistribuÈ›iaâ€ de pe pagina unei Ã®nregistrÄƒri, caseta cu regia, povestitorul È™i ceilalÈ›i nu mai apare goalÄƒ cÃ¢nd Ã®nregistrarea are doar actori, È™i nici lista de actori cÃ¢nd are doar regie sau povestitor.

## [1.23.1] - 2026-11-24

### Removed
- Sigla mare de deasupra titlului de pe prima paginÄƒ, Ã®n toate temele: sigla apÄƒrea de douÄƒ ori, o datÄƒ sus, Ã®n meniu, È™i o datÄƒ chiar dedesubt.

## [1.23.0] - 2026-11-24

### Added
- Zece teme noi, vesele, pentru copii, care schimbÄƒ nu doar culorile, ci È™i locul lucrurilor pe paginÄƒ: PlastilinÄƒ, Caiet, Galerie, AfiÈ™, HartÄƒ, Cosmos, Jeleu, Vinil, HÃ¢rtie È™i AbÈ›ibilduri.
- ÃŽn Jeleu meniul stÄƒ jos, ca Ã®ntr-o aplicaÈ›ie; Ã®n Cosmos stÄƒ Ã®ntr-o coloanÄƒ Ã®n stÃ¢nga; Ã®n AfiÈ™ poveÈ™tile sunt un program numerotat, Ã®n HartÄƒ o potecÄƒ, Ã®n Vinil discul iese din copertÄƒ È™i se Ã®nvÃ¢rte cÃ¢t timp asculÈ›i.

### Changed
- ÃŽn meniul â€žTemÄƒâ€, temele stau pe douÄƒ coloane, iar schimbarea limbii e la sfÃ¢rÈ™it, dupÄƒ o linie.

### Removed
- Temele BÄƒieÈ›i È™i Fete. Cine le alesese vede acum tema ClasicÄƒ.

## [1.22.1] - 2026-11-24

### Changed
- La poveÈ™tile de pe YouTube, video-ul apare acum Ã®ntr-un pÄƒtrat mic, de 200Ã—200, Ã®n dreapta, deasupra playerului. Pe telefon nu mai ocupÄƒ toatÄƒ lÄƒÈ›imea ecranului, iar pe calculator e mai mic decÃ¢t Ã®nainte.

## [1.22.0] - 2026-11-24

### Removed
- Butonul â€žDe ascultatâ€ de la Ã®nregistrÄƒri È™i lista â€žDe ascultatâ€ din â€žAle meleâ€. Ce vrei sÄƒ pÄƒstrezi pui la favorite, cu â€žSalveazÄƒâ€.

### Fixed
- Butonul â€žAscultÄƒâ€ e din nou pe pagina unei poveÈ™ti. Versiunea 1.21.2 Ã®l scosese din greÈ™ealÄƒ.

## [1.21.2] - 2026-11-24

### Added
- ÃŽn subsolul paginii, Ã®n dreapta: â€žContact/feedback - liviu.ovhâ€, cu link spre site-ul autorului.

### Removed
- Butonul â€žAscultÄƒâ€ de pe pagina unei poveÈ™ti. Acolo rÄƒmÃ¢ne â€žSalveazÄƒâ€; fiecare Ã®nregistrare din listÄƒ are Ã®n continuare butonul ei â€žAscultÄƒâ€.

## [1.21.1] - 2026-11-24

### Removed
- **PoveÈ™ti scoase:** Sursa â€žLegendele Dobrogeiâ€ È™i cele 9 legende rÄƒmase de acolo: au fost fÄƒcute pentru publicul larg, nu pentru copii.

## [1.21.0] - 2026-11-24

### Added
- PoveÈ™tile scrise de mai mulÈ›i autori Ã®i aratÄƒ pe fiecare separat, cu pagina lui, de exemplu Sanda Socoliuc È™i Vasile Socoliuc sau Charles È™i Mary Lamb.
- 70 de poveÈ™ti care nu aveau rezumat au acum unul, scris dupÄƒ ce s-a ascultat Ã®nregistrarea.

### Changed
- Catalogul e pentru copii de pÃ¢nÄƒ la 10 ani: filtrul de vÃ¢rstÄƒ se opreÈ™te la 10 ani, iar vÃ¢rstele recomandate au fost verificate dupÄƒ sursÄƒ È™i dupÄƒ conÈ›inut (51 corectate).
- O sursÄƒ trebuie sÄƒ aibÄƒ cel puÈ›in 5 Ã®nregistrÄƒri. â€žTeatru Subtitratâ€ a rÄƒmas cu 4 È™i nu mai apare.

### Removed
- **PoveÈ™ti scoase:** PoveÈ™tile profund religioase: cele despre Iisus, NaÈ™terea Domnului, sfinÈ›i sau alte credinÈ›e (28 de poveÈ™ti).
- **PoveÈ™ti scoase:** PoveÈ™tile care sunt pentru copii mai mari sau adulÈ›i, dupÄƒ ce au fost verificate: â€žHanul AncuÈ›eiâ€, â€žLuceafÄƒrulâ€, â€žCÄƒlin (file din poveste)â€, â€žCocoÈ™atul de la Notre-Dameâ€, â€žMeÈ™terul Manoleâ€ È™i altele.
- **PoveÈ™ti scoase:** ÃŽnregistrÄƒrile care nu mai porneau Ã®n player: 14 videoclipuri YouTube care nu mai pot fi redate pe alte site-uri È™i 14 fiÈ™iere LaTimp pe care site-ul lor nu le mai dÄƒ altor site-uri.

### Fixed
- 5 Ã®nregistrÄƒri puse de douÄƒ ori È™i 2 poveÈ™ti dublate (de exemplu â€žFeciorul cel vrednicâ€ e â€žZÃ¢na Zorilorâ€) sunt acum una singurÄƒ.
- 248 de roluri din distribuÈ›ii au acum diacritice, iar cÃ¢teva titluri È™i autori au fost corectaÈ›i.
- â€žMÄƒrÄƒÈ™eÈ™tiâ€ a revenit: e de pe un disc pentru elevii de clasa a III-a.

## [1.20.2] - 2026-11-23

### Fixed
- Pe telefon, Ã®n modul â€žVersiune pentru desktopâ€ sau cu pagina mÄƒritÄƒ cu douÄƒ degete, playerul stÄƒ acum jos pe ecran, la mÄƒrimea obiÈ™nuitÄƒ, Ã®n loc sÄƒ disparÄƒ sau sÄƒ se miÈ™te.

## [1.20.1] - 2026-11-23

### Removed
- **PoveÈ™ti scoase:** Au fost scoase 48 de poveÈ™ti nepotrivite pentru copii: satire È™i comedii pentru adulÈ›i, poveÈ™ti despre sinucidere, crimÄƒ sau infidelitate, legende dobrogene prea dure È™i cele opt monologuri 13+ de la 3g RadioActiv.
- Sursele 3g RadioActiv È™i Teatrul Stela Popescu nu mai apar, pentru cÄƒ au rÄƒmas cu trei Ã®nregistrÄƒri sau mai puÈ›in.

### Fixed
- 13 poveÈ™ti care erau de fapt aceeaÈ™i poveste sub alt titlu au fost unite, de exemplu â€žSpiriduÈ™iiâ€ È™i â€žDarul spiriduÈ™ilorâ€ sau â€žRapunzelâ€ È™i â€žSÄƒlÄƒÈ›icaâ€.
- AcelaÈ™i actor nu mai apare cu douÄƒ nume diferite (de exemplu Florian PittiÈ™ È™i Florian Pitis), iar â€žX È™i alÈ›iiâ€ nu mai e tratat ca un singur nume.
- Unele Ã®nregistrÄƒri mai grele, ca â€žBarbÄƒ AlbastrÄƒâ€, â€žOliver Twistâ€ sau â€žHanul AncuÈ›eiâ€, au acum o vÃ¢rstÄƒ recomandatÄƒ mai mare.
- Titluri corectate: â€žCei trei muÈ™chetariâ€, â€žPenelul fermecatâ€ È™i altele.

## [1.20.0] - 2026-11-23

### Added
- Butonul â€žSurprinde-mÄƒ!â€ e acum È™i Ã®n bara de sus È™i Ã®n player: porneÈ™te o poveste la Ã®ntÃ¢mplare din tot catalogul.

### Changed
- Butonul de limbÄƒ (RO/EN) s-a mutat Ã®n meniul â€žTemÄƒâ€.

## [1.19.2] - 2026-11-23

### Removed
- **PoveÈ™ti scoase:** Au fost eliminate cele 16 Ã®nregistrÄƒri LibriVox Ã®n englezÄƒ, sursa È™i cele 9 poveÈ™ti care nu aveau alte Ã®nregistrÄƒri.

## [1.19.1] - 2026-11-23

### Fixed
- AplicaÈ›ia se Ã®ncarcÄƒ È™i cÃ¢nd nu se cunoaÈ™te dispoziÈ›ia unei Ã®nregistrÄƒri; metadatele necunoscute nu mai apar ca rÃ¢nduri goale.
- Marcajul â€žâ‰ˆâ€ apare pentru clasificÄƒrile estimate din Ã®nregistrÄƒrile noi.
- Au fost completate rezumate, teme È™i personaje acolo unde sursele le confirmÄƒ.

## [1.19.0] - 2026-11-23

### Added
- **PoveÈ™ti noi:** 71 de poveÈ™ti È™i 93 de Ã®nregistrÄƒri noi din Gong, Culturalia, LaTimp.eu, PoveÈ™ti Alese, MiniPoveÈ™ti, LibriVox, Teatru pe Vinil, Teatrul Colibri, Teatrul Stela Popescu È™i Internet Archive.
- 111 linkuri verificate au fost adÄƒugate la Ã®nregistrÄƒri existente.

### Removed
- **PoveÈ™ti scoase:** Au fost scoase sursele cu mai puÈ›in de trei Ã®nregistrÄƒri È™i cele trei Ã®nregistrÄƒri care existau doar acolo.

## [1.18.0] - 2026-11-23

### Added
- Filtru nou de duratÄƒ: â€žsub 6 minâ€. OpÈ›iunea â€žsub 15 minâ€ a devenit â€ž6â€“15 minâ€.

## [1.17.0] - 2026-11-23

### Changed
- AplicaÈ›ia porneÈ™te mai repede. Pe un telefon obiÈ™nuit, pagina principalÄƒ apare cu aproape o treime mai devreme, iar dupÄƒ o actualizare a aplicaÈ›iei se descarcÄƒ de zece ori mai puÈ›in, pentru cÄƒ lista poveÈ™tilor rÄƒmÃ¢ne salvatÄƒ Ã®n browser.
- CÄƒutarea rÄƒspunde pe loc la fiecare literÄƒ, chiar È™i cu greÈ™eli de scriere. PÃ¢nÄƒ acum o literÄƒ putea dura aproape o secundÄƒ.
- Fonturile vin chiar de pe site-ul Povesteca, nu de la Google. Pagina nu mai aÈ™teaptÄƒ dupÄƒ alt site, iar Google nu mai aflÄƒ cine intrÄƒ. Literele aratÄƒ la fel.

## [1.16.1] - 2026-11-23

### Added
- Fotografii noi cu licenÈ›e libere pentru nouÄƒ autori, actori È™i muzicieni din catalog, fiecare cu autor, licenÈ›Äƒ È™i link cÄƒtre sursÄƒ pe pagina persoanei.

### Changed
- Pe lÃ¢ngÄƒ licenÈ›ele Creative Commons deja acceptate, pozele pot veni acum È™i sub Public Domain Mark, GFDL, Free Art License sau Open Government Licence.

## [1.16.0] - 2026-11-23

### Added
- **PoveÈ™ti noi:** 35 de poveÈ™ti interpretate de actori, din arhiva Radio RomÃ¢nia de pe LaTimp.eu È™i seria 3g HUB â€žS-a Ã®ntÃ¢mplat Ã®ntr-o joiâ€ (8 piese).
- ÃŽn Ã®nregistrÄƒrile 3g HUB apare È™i creditul pentru realizarea sunetului.

### Removed
- **PoveÈ™ti scoase:** Au fost scoase cele 7 Ã®nregistrÄƒri inCAP care se ascultau doar pe SoundCloud.

## [1.15.7] - 2026-11-23

### Fixed
- Cele 19 poveÈ™ti din â€žCutiuÈ›a cu poveÈ™tiâ€ au acum rezumate reale, iar Ã®nregistrÄƒrile au regia, muzica È™i rolurile completate de pe disc; â€žFiii Soareluiâ€ are anul corect, 2005.

## [1.15.6] - 2026-11-23

### Changed
- Pe pagina Ã®nregistrÄƒrii, nota actualÄƒ È™i stelele pentru vot (â€žCum È›i s-a pÄƒrut?â€) stau acum pe aceeaÈ™i linie pe ecranele late.

## [1.15.5] - 2026-11-23

### Changed
- Internet Archive nu mai este sursa implicitÄƒ atunci cÃ¢nd o Ã®nregistrare existÄƒ È™i ca audio direct sau pe YouTube; sursele de studio pornesc primele, iar Internet Archive rÄƒmÃ¢ne ca rezervÄƒ.
- La egalitate Ã®ntre mai multe Ã®nregistrÄƒri ale aceleiaÈ™i poveÈ™ti, sursele audio directe È™i YouTube sunt preferate faÈ›Äƒ de Internet Archive.

### Removed
- RÃ¢ndul â€žRedareâ€ È™i nota despre blocarea ecranului la YouTube au fost scoase de pe pagina Ã®nregistrÄƒrii.

## [1.15.4] - 2026-11-23

### Fixed
- Trei personaje din Ã®nregistrarea â€žAlmaâ€ (Metina, Licia, Khan) adÄƒugate pe pagina poveÈ™tii.

 - 2026-11-23

### Changed
- Metadatele au fost verificate poveste cu poveste È™i Ã®nregistrare cu Ã®nregistrare: 688 de rezumate, 652 de liste de personaje, 358 de ani de poveste, 286 de ani de Ã®nregistrare È™i 369 de distribuÈ›ii È™i regii completate sau corectate.
- 350 de Ã®nregistrÄƒri au primit coperta discului sau a videoclipului original.
- Origini noi Ã®n filtre: slovacÄƒ, olandezÄƒ, galezÄƒ, brazilianÄƒ, letonÄƒ, slovenÄƒ, austriacÄƒ, cipriotÄƒ, mexicanÄƒ, croatÄƒ È™i australianÄƒ.

### Fixed
- Ani greÈ™iÈ›i (â€žFram, ursul polarâ€ 1932, â€žSarea Ã®n bucateâ€ 1887, â€žScufiÈ›a RoÈ™ieâ€ 1961, â€žPalatul de cleÈ™tarâ€ 1884), ani de reeditare confundaÈ›i cu anul producÈ›iei È™i durate de secvenÈ›e.
- Linkuri moarte È™i un link YouTube care ducea la altÄƒ producÈ›ie.
- â€žCei doi prieteniâ€ a fost unit cu â€žPrietenul devotatâ€, iar â€žCÃ¢tÄƒ muncÄƒ adunatÄƒ!â€ cu varianta de pe disc.
- â€žPovestea lui MoÈ™ CrÄƒciunâ€ (1994, de Maria Ioana Vasiloiu) a fost separatÄƒ de adaptarea A Fost OdatÄƒ.

## [1.15.2] - 2026-11-23

### Changed
- Listele â€žAltÄƒ sursÄƒâ€ È™i viteza din player, â€žOrdineâ€ È™i filtrul â€žVÃ¢rstÄƒâ€ se deschid acum Ã®n culorile temei, ca listele din filtre, nu Ã®n lista standard a telefonului.

## [1.15.1] - 2026-11-23

### Changed
- Pe telefon, bara de derulare din player ocupÄƒ acum tot rÃ¢ndul, de la stÃ¢nga la dreapta, iar butoanele stau sub ea. E mai uÈ™or sÄƒ sari exact unde vrei Ã®n poveste.

## [1.15.0] - 2026-11-23

### Added
- PoÈ›i pune la favorite È™i **oameni** (autori, actori, regizori), **surse** È™i **discuri sau serii**, cu inima de pe pagina lor. Le gÄƒseÈ™ti Ã®n **Ale mele**, lÃ¢ngÄƒ poveÈ™tile È™i Ã®nregistrÄƒrile salvate. Totul rÄƒmÃ¢ne doar Ã®n browser, fÄƒrÄƒ cont.
- ÃŽn **Ale mele**, butonul **Surprinde-mÄƒ din favorite** porneÈ™te o Ã®nregistrare la Ã®ntÃ¢mplare din tot ce ai la favorite.

### Changed
- 185 de poveÈ™ti au primit rezumate adevÄƒrate, scrise dupÄƒ descrierea de la sursÄƒ sau dupÄƒ textul poveÈ™tii. Rezumatele copiate de pe YouTube (â€žI have no intent to sellâ€¦â€) È™i cele de forma â€žPoveste: â€žTitluâ€.â€ au dispÄƒrut. Unde nu se È™tie despre ce e povestea, pagina nu mai aratÄƒ niciun rezumat.
- Rezumatele care nu aveau diacritice le au acum.
- 21 de colecÈ›ii È™i discuri au primit o descriere.

### Fixed
- â€žMoÈ™neagul È™i meriiâ€ (disc) arÄƒta o duratÄƒ de 26 de secunde. Acum aratÄƒ 4 minute, cÃ¢t are Ã®nregistrarea.
- Originea poveÈ™tilor rrome apare acum ca â€žrromÄƒâ€, nu â€žromaniâ€.

## [1.14.0] - 2026-11-23

### Added
- **PoveÈ™ti noi:** 40 de titluri È™i 42 de Ã®nregistrÄƒri noi, printre care toate cele 20 de spectacole din â€žLegendele Dobrogeiâ€, primele trei episoade din â€žAventurile lui Jonathan Gullibleâ€ È™i seria â€žPrezent! REscrisâ€.
- â€žPrinÈ›esa Curcubeuâ€, â€žMuntele de sticlÄƒâ€, â€žBroscoiulâ€ È™i alte montÄƒri radiofonice, plus noi linkuri de rezervÄƒ pentru â€žMuck cel micâ€ È™i â€žAventura CÄƒpitanului Vicâ€.

### Changed
- PoveÈ™tile disponibile pe SoundCloud se deschid la sursÄƒ prin butonul â€žDeschide la sursÄƒâ€.

## [1.13.1] - 2026-11-23

### Added
- LegÄƒturi noi spre Wikipedia È™i Goodreads pentru poveÈ™ti, autori È™i oamenii din distribuÈ›ie: 296 de poveÈ™ti au acum link Wikipedia (faÈ›Äƒ de 68), 373 au paginÄƒ Goodreads (faÈ›Äƒ de 29), 553 de persoane au articol Wikipedia È™i 202 autori au paginÄƒ Goodreads.
- 117 fotografii noi cu licenÈ›e permisive pentru autori, actori È™i regizori (405 persoane cu pozÄƒ Ã®n total), din Wikimedia Commons, Arhiva NaÈ›ionalÄƒ de Filme (Culturalia) È™i Flickr, fiecare cu autor, licenÈ›Äƒ È™i link cÄƒtre sursÄƒ la finalul paginii persoanei.

### Changed
- Subsolul paginilor de persoane aratÄƒ acum numele real al sursei fotografiei (Wikimedia Commons, Culturalia, Flickr etc.) È™i licenÈ›a tradusÄƒ corect, iar pozele care nu se mai Ã®ncarcÄƒ se ascund discret.

### Fixed
- Scoase potriviri greÈ™ite din Wikidata (de exemplu *Dumitru Petrescu* sau *Alexandru Minculescu*) È™i adÄƒugate articole Wikipedia Ã®n limba romÃ¢nÄƒ pentru romÃ¢ni È™i poveÈ™ti romÃ¢neÈ™ti, respectiv englezÄƒ pentru restul.

## [1.13.0] - 2026-11-23

### Added
- **PoveÈ™ti noi:** 85 de Ã®nregistrÄƒri din Fonoteca de Aur **Radio Moldova (Teleradio-Moldova)** â€” 25 de spectacole integrale de teatru radiofonic pentru copii (*Teatru la microfon*, printre care *Aventurile lui Tom Sawyer*, *Insula misterioasÄƒ*, *Peppi Ciorap-Lung*, *Mica VrÄƒjitoare*, *CrÄƒiÈ›a Florilor / DegeÈ›ica*, *Pinguinul Apolodor* È™i *Mowgli*) È™i 60 de poveÈ™ti scurte de searÄƒ din seria *Povestea de searÄƒ* (Spiridon Vangheli cu *GuguÈ›Äƒ*, Grigore Vieru, Ion DruÈ›Äƒ, Ion CreangÄƒ, FraÈ›ii Grimm, Gianni Rodari, Dumitru Matcovschi, Nicolae Dabija, Aureliu Busuioc È™i poveÈ™ti populare).
- Redare directÄƒ Ã®n paginÄƒ pentru fluxuri audio HLS (`.m3u8`), astfel Ã®ncÃ¢t Ã®nregistrÄƒrile Radio Moldova merg direct Ã®n player, cu derulare, vitezÄƒ È™i temporizator de somn, fÄƒrÄƒ reclame.
- Cinci colecÈ›ii noi (*Radio Moldova â€“ Teatru la microfon pentru copii*, *Radio Moldova â€“ Povestea de searÄƒ*, *Baba Dochia â€“ Trei legende romÃ¢neÈ™ti*, discul Electrecord `EXC 401` È™i *Povestiri din provincia de altÄƒdatÄƒ*), plus fotografii È™i legÄƒturi noi din Wikidata pentru autorii È™i actorii adÄƒugaÈ›i.

### Changed
- ÃŽnregistrÄƒrile care legau mai multe poveÈ™ti Ã®ntr-un singur fiÈ™ier audio direct au fost Ã®mpÄƒrÈ›ite Ã®n poveÈ™ti separate, cu pornire È™i oprire automatÄƒ la secunda potrivitÄƒ: cele trei legende *Baba Dochia* (*Fata de Ã®mpÄƒrat*, *Soacra È™i nora*, *LÃ¢na albÄƒ*, cu oglinzi YouTube individuale pentru primele douÄƒ È™i regia corectatÄƒ la Vasile Manta), cele patru povestiri de Lev Tolstoi de pe discul `EXC 401` (*Un singur fiu*, *CeaÈ™ca spartÄƒ*, *Bunicul È™i nepotul*, *MoÈ™neagul È™i merii*) È™i cele douÄƒ schiÈ›e de Ion AgÃ¢rbiceanu (*Milionul* È™i *Cum ne Ã®nÈ™elÄƒm*).

### Fixed
- Pentru poveÈ™tile aflate Ã®n mijlocul unei Ã®nregistrÄƒri mai lungi, playerul porneÈ™te acum sigur de la Ã®nceputul poveÈ™tii alese, aratÄƒ durata È™i progresul ei reale, iar butonul â€žContinuÄƒ de laâ€¦â€ È™i barele din â€žContinuÄƒ sÄƒ asculÈ›iâ€ È™i â€žIstoricâ€ afiÈ™eazÄƒ poziÈ›ia corectÄƒ Ã®n poveste.

## [1.12.2] - 2026-11-23

### Changed
- Pe pagina poveÈ™tii, personajele È™i genul se pot apÄƒsa, ca originea È™i temele: duc Ã®n **ExploreazÄƒ** la toate poveÈ™tile cu acelaÈ™i personaj sau din acelaÈ™i gen.
- Pe pagina Ã®nregistrÄƒrii se pot apÄƒsa È™i tipul, interpretarea, muzica, efectele sonore È™i atmosfera.

### Fixed
- Paginile unor colecÈ›ii noi (de exemplu *MiniREACTOR & Radio Cluj* sau *Aventurile lui Pippin cel Curios*) rÄƒmÃ¢neau goale. Acum se deschid.

## [1.12.1] - 2026-11-23

### Fixed
- **Surprinde-mÄƒ!** de pe prima paginÄƒ alege acum din toate poveÈ™tile. PÃ¢nÄƒ acum folosea, fÄƒrÄƒ sÄƒ se vadÄƒ, ultimele filtre alese Ã®n **ExploreazÄƒ**, aÈ™a cÄƒ dÄƒdea des aceleaÈ™i cÃ¢teva.
- Fiecare poveste are aceeaÈ™i È™ansÄƒ, oricÃ¢te Ã®nregistrÄƒri ar avea, iar una nu se repetÄƒ pÃ¢nÄƒ nu le-a dat pe toate. Cele ascultate deja vin la urmÄƒ.

## [1.12.0] - 2026-11-23

### Added
- Filtrul **DistribuÈ›ie È™i regie** Ã®n **ExploreazÄƒ**: alegi un actor, un narator, un regizor sau compozitorul È™i vezi doar Ã®nregistrÄƒrile la care a lucrat. LÃ¢ngÄƒ fiecare nume scrie la cÃ¢te Ã®nregistrÄƒri apare.

### Changed
- Listele foarte lungi din filtre aratÄƒ primele 300 de nume, ca sÄƒ se deschidÄƒ repede È™i pe telefon. Pe ceilalÈ›i Ã®i gÄƒseÈ™ti scriind cÃ¢teva litere.

## [1.11.0] - 2026-11-23

### Added
- **PoveÈ™ti noi:** 43 de poveÈ™ti È™i 56 de Ã®nregistrÄƒri din cinci surse noi de teatru radiofonic È™i poveÈ™ti dramatizate â€” **MiniREACTOR & Radio Cluj** (6 spectacole radiofonice contemporane Ã®n regia Selmei DragoÈ™), **Teatrul â€žColibriâ€ Craiova** (6 adaptÄƒri de teatru radiofonic de Adriana Ioncu), **AsociaÈ›ia Arteka** (*Aventura CÄƒpitanului Vic Ã®n Lumea RealÄƒ* È™i *Hermann*, audio direct MP3), **CutiuÈ›a cu poveÈ™ti & PoveÈ™ti ascultÄƒtoare** (albumele cu Florin Piersic, Daniela Nane, Florin Piersic Jr., Iurie Darie, Anca Pandrea È™i Damian Victor Oancea) È™i **Pippin cel Curios** (11 poveÈ™ti audio dramatizate pe roluri despre patrimoniu).
- Spectacolul *Fereastra care n-avea somn* de Selma DragoÈ™ (regia Mihnea Chelaru, 2025) de pe **eTeatru** È™i montarea radiofonicÄƒ *Un PaÈ™te fericit!* (cu Ruxandra Sireteanu, Marius Rizea È™i Mircea Constantinescu).
- È˜apte colecÈ›ii noi pentru seriile È™i albumele adÄƒugate, plus fotografii È™i legÄƒturi noi din Wikidata pentru actorii È™i autorii noi.

### Changed
- Oglinzi YouTube suplimentare de rezervÄƒ pentru *Papuciada*, *Èšugulea* È™i *Legenda ouÄƒlor roÈ™ii* (completatÄƒ cu anul 1993 È™i restul distribuÈ›iei).

## [1.10.1] - 2026-11-23

### Changed
- Pagina **Surse** aratÄƒ sus cÃ¢te surse sunt Ã®n total È™i cÃ¢te poveÈ™ti È™i Ã®nregistrÄƒri au Ã®mpreunÄƒ.
- Pe telefon, totalurile de sub titluri nu se mai rup Ã®ntre numÄƒr È™i cuvÃ¢nt.

## [1.10.0] - 2026-11-23

### Added
- LÃ¢ngÄƒ fiecare nume din listele de filtre scrie cÃ¢te sunt: cÃ¢te poveÈ™ti are un autor sau un personaj, cÃ¢te Ã®nregistrÄƒri are o sursÄƒ sau un disc.
- Pagina unei surse aratÄƒ sus cÃ¢te poveÈ™ti È™i cÃ¢te Ã®nregistrÄƒri are.
- PoveÈ™tile cu mai multe Ã®nregistrÄƒri aratÄƒ pe card cÃ¢te sunt.
- Titlurile secÈ›iunilor aratÄƒ cÃ¢te elemente au, ca **ÃŽnregistrÄƒri (175)** sau **PoveÈ™ti (33)**, pe paginile surselor, colecÈ›iilor, oamenilor, Ã®n **ExploreazÄƒ** È™i Ã®n **Ale mele**.

## [1.9.0] - 2026-11-23

### Added
- **PoveÈ™ti noi:** pistele individuale de pe discurile Electrecord (*PÄƒsÄƒrile de lut*, *ÃŽntoarcerea cerbilor*, *Oglinda nÄƒzdrÄƒvanÄƒ*, *Alma*, *Voinicul Bob de GrÃ¢u*, *Marele duel Voltaâ€“Galvani*, *IarnÄƒ ca-n poveste*, *O pÄƒÈ›anie cu un toc*, *Guturaiul*, *CÃ¢tÄƒ muncÄƒ adunatÄƒ!*, *Cri-Cri*, *Rodica LÄƒcomica*, *O Ã®ntÃ¢mplare Ã®n pÄƒdure*, *Toomai È™i elefanÈ›ii* È™i *Fata moÈ™ului cea cuminte È™i harnicÄƒ* de FraÈ›ii Grimm), Ã®n locul fiÈ™ierelor lungi Ã®n care erau lipite mai multe poveÈ™ti.
- Cine citeÈ™te povestea la **A Fost OdatÄƒ** (~170 de Ã®nregistrÄƒri), distribuÈ›iile complete pentru spectacolele Ã®n mai multe episoade de pe **eTeatru** (*CÄƒrÈ›ile de lut*, *Tabloul cel viu*, *Ileana CosÃ¢nzeana È™i IonicÄƒ FÄƒt-Frumos*, *Andilandi*), precum È™i autorii, regizorii È™i adaptatorii lipsÄƒ din fiÈ™ele surselor.

### Changed
- ÃŽnregistrÄƒrile care adunau mai multe poveÈ™ti pe aceeaÈ™i bandÄƒ (*Recitindu-l pe CreangÄƒ*, *PoveÈ™tile È˜eherezadei*, *PoveÈ™ti despre Iisus*, *CiocÄƒnituri Ã®n fereastrÄƒ È™i O veveriÈ›Äƒ care zboarÄƒ*) sunt acum Ã®mpÄƒrÈ›ite pe fiecare poveste Ã®n parte, iar playerul aratÄƒ È™i redÄƒ doar durata poveÈ™tii alese.
- Cele 11 lecturi de searÄƒ ale actriÈ›ei **Elena Pop** din *Arhiva Radio RomÃ¢nia* poartÄƒ acum titlurile, autorii È™i anii reali ai fiecÄƒrei poveÈ™ti (*Cine le va gÄƒsi?*, *CocoÈ™elul Timotei*, *Pricoliciul Alandala*, *SpiriduÈ™ul*, *Fluturele*, *FetiÈ›a din ploaie*, *O poveste de necrezut*, *Ciobul de sticlÄƒ*, *Deochiatul*, *Pescarul*, *O faptÄƒ bunÄƒ*).
- PoveÈ™tile È™i Ã®nregistrÄƒrile dublate dintre surse au fost reunite Ã®ntr-o singurÄƒ intrare cu mai multe linkuri, iar numele actorilor, regizorilor È™i autorilor au fost unificate.

### Fixed
- DistribuÈ›iile inversate dintre *David Copperfield* (1954) È™i *Oliver Twist* (1954), precum È™i linkurile amestecate Ã®ntre *PunguÈ›a cu doi bani* (1963 / 2003), *Povestea unui om leneÈ™* È™i *Amintiri din copilÄƒrie* (capitolele 1 È™i 2).

### Removed
- **PoveÈ™ti scoase:** Trei Ã®nregistrÄƒri cu voci sintetice (AI) È™i douÄƒ Ã®nregistrÄƒri de amatori care nu respectau regulile catalogului.

## [1.8.0] - 2026-11-23

### Added
- Filtru dupÄƒ **personaj** Ã®n **ExploreazÄƒ**: Lupul, Capra, Harap-Alb È™i ceilalÈ›i.
- Filtrul **AratÄƒ**, cu **PoveÈ™ti** sau **ÃŽnregistrÄƒri**, pentru cÃ¢nd vrei sÄƒ vezi doar una dintre ele.
- ÃŽn listele lungi din filtre (autor, personaj, sursÄƒ, disc, origine) poÈ›i scrie cÃ¢teva litere È™i rÄƒmÃ¢n doar numele potrivite: â€žionâ€ lasÄƒ Ion CreangÄƒ, Ion Luca Caragiale È™i ceilalÈ›i Ion.

### Changed
- ÃŽn **ExploreazÄƒ** apar Ã®ntÃ¢i poveÈ™tile, apoi Ã®nregistrÄƒrile. CÃ¢nd cauÈ›i â€žcapraâ€, vezi mai Ã®ntÃ¢i povestea, iar dedesubt toate Ã®nregistrÄƒrile ei.
- Listele din filtre au culorile temei alese, nu mai sunt lista simplÄƒ a browserului.
- Butonul **AltÄƒ sursÄƒ** din player deschide lista surselor, ca sÄƒ o alegi direct pe cea doritÄƒ, nu una dupÄƒ alta.
- Pe tema BÄƒieÈ›i, rezultatele din **ExploreazÄƒ** stau pe douÄƒ coloane lÃ¢ngÄƒ filtre, ca titlurile sÄƒ aibÄƒ loc.

## [1.7.0] - 2026-11-23

### Added
- ÃŽn **ExploreazÄƒ** existÄƒ ordinea **La Ã®ntÃ¢mplare**.

### Changed
- **ExploreazÄƒ** se deschide acum cu Ã®nregistrÄƒrile amestecate la Ã®ntÃ¢mplare, Ã®n altÄƒ ordine la fiecare vizitÄƒ, ca sÄƒ dai mereu peste altceva. Ordinea rÄƒmÃ¢ne aceeaÈ™i cÃ¢t rÄƒsfoieÈ™ti, iar cÃ¢nd cauÈ›i ceva, primele sunt tot cele mai potrivite.

## [1.6.1] - 2026-11-23

### Changed
- Prima paginÄƒ spune mai clar ce e Povesteca: poveÈ™ti pentru copii fÄƒcute ca sÄƒ fie ascultate, jucate de actori, cu regie, muzicÄƒ È™i efecte sonore.
- Pe telefon, bara playerului lasÄƒ loc titlului. Celelalte surse ale unei Ã®nregistrÄƒri se aleg de pe pagina ei sau din **Noapte bunÄƒ**.
- CÃ¢nd o Ã®nregistrare are douÄƒ linkuri pe aceeaÈ™i platformÄƒ, butoanele lor sunt numerotate (â€žInternet Archive 1â€, â€žInternet Archive 2â€).

### Fixed
- Pe pagina poveÈ™tii, etichete ca **Origine** È™i **Despre ce e** stau acum pe acelaÈ™i rÃ¢nd cu valorile lor.
- Pe tema Fete, un rÃ¢nd de poveÈ™ti care nu e plin stÄƒ centrat, iar iconiÈ›ele de pe Ã®nregistrÄƒri sunt aliniate cu textul.
- IconiÈ›a de lÃ¢ngÄƒ numele actorilor stÄƒ lÃ¢ngÄƒ primul rÃ¢nd, nu la mijlocul listei.
- Butoanele de sursÄƒ È™i **AltÄƒ sursÄƒ** se apasÄƒ mai uÈ™or cu degetul.
- Pe telefoanele de 360 px, **ExploreazÄƒ** È™i **Noapte bunÄƒ** Ã®ncap pe acelaÈ™i rÃ¢nd.

## [1.6.0] - 2026-11-23

### Added
- **Viteza de redare** Ã®n player: butonul â€ž1Ã—â€, lÃ¢ngÄƒ lunÄƒ, schimbÄƒ viteza de la 0,5Ã— la 2Ã—, din sfert Ã®n sfert. Merge È™i pe YouTube, È™i pe fiÈ™ierele audio, iar viteza aleasÄƒ rÄƒmÃ¢ne È™i la urmÄƒtoarea poveste.

### Changed
- Pe telefon, butonul â€žAltÄƒ sursÄƒâ€ din player e mai scurt, ca sÄƒ Ã®ncapÄƒ lÃ¢ngÄƒ vitezÄƒ.

## [1.5.1] - 2026-11-23

### Changed
- Pe prima paginÄƒ, rafturile **Pentru seara asta**, **Teatru radiofonic**, **Cu mulÈ›i actori** È™i **PoveÈ™ti scurte** aratÄƒ alte poveÈ™ti la fiecare vizitÄƒ, alese la Ã®ntÃ¢mplare. CÃ¢t navighezi prin site rÄƒmÃ¢n aceleaÈ™i, ca sÄƒ le gÄƒseÈ™ti cÃ¢nd te Ã®ntorci.

## [1.5.0] - 2026-11-23

### Added
- **PoveÈ™ti noi:** catalogul ajunge la 1.178 de poveÈ™ti È™i 1.452 de Ã®nregistrÄƒri din 19 surse gratuite. Au intrat È™ase surse noi â€” Teatrul de PÄƒpuÈ™i â€žPuckâ€ Cluj-Napoca, Teatrul â€žGongâ€ Sibiu (inclusiv *Trilogia CreangÄƒ*, *Trilogia Petre Ispirescu* È™i *PoveÈ™ti de iarnÄƒ* cu Marian RÃ¢lea), *SomnoroÈ™i PoveÈ™ti Audio* (episoadele gratuite cu Mihaela Tatu), Opera ComicÄƒ pentru Copii (*PoveÈ™ti cu Bubu*), Teatrul Ion CreangÄƒ È™i arhiva de teatru radiofonic Ady Magdici â€” plus completÄƒri pe eTeatru, Arhiva Radio RomÃ¢nia, A Fost OdatÄƒ, Oameni mici È™i mari, Teatru Radiofonic, Teatru pe Vinil, Teatru Subtitrat È™i Electrecord.
- 19 colecÈ›ii noi (Ã®ntre care *Harap-Alb* È™i *Un colind de CrÄƒciun* de la Teatrul â€žPuckâ€, seriile Teatrului â€žGongâ€, *Hanul AncuÈ›ei*, *PoveÈ™ti cu Bubu* È™i seriile Teatrului Ion CreangÄƒ).
- Pagini È™i legÄƒturi noi cu fotografii, Wikipedia È™i Goodreads pentru actorii, autorii È™i cÄƒrÈ›ile adÄƒugate.

### Changed
- 176 de oglinzi de rezervÄƒ adÄƒugate pentru Ã®nregistrÄƒri existente (inclusiv videoclipurile oficiale Electrecord), cu sursele directe fÄƒrÄƒ reclame mereu primele, ca povestea sÄƒ porneascÄƒ È™i cÃ¢nd un link dispare.

### Fixed
- 32 de poveÈ™ti È™i 28 de Ã®nregistrÄƒri duplicate au fost comasate fÄƒrÄƒ sÄƒ se piardÄƒ niciun link, iar titlurile, autorii, originile È™i rezumatele greÈ™ite au fost corectate.
- Numele de actori È™i autori scrise Ã®n mai multe feluri (cu sau fÄƒrÄƒ diacritice) duc acum la aceeaÈ™i paginÄƒ.
- Linkurile stricate spre paginile Itsy Bitsy È™i Arhiva Radio RomÃ¢nia din pagina **Surse** au fost reparate.

## [1.4.1] - 2026-11-22

### Changed
- RegulÄƒ nouÄƒ pentru catalog: aceeaÈ™i Ã®nregistrare gÄƒsitÄƒ È™i pe altÄƒ platformÄƒ se adaugÄƒ ca sursÄƒ Ã®n plus, ca povestea sÄƒ porneascÄƒ È™i cÃ¢nd un link dispare. Primul vine linkul fÄƒrÄƒ reclame.

## [1.4.0] - 2026-11-22

### Added
- O paginÄƒ pentru fiecare om din catalog: autori, actori, naratori, regizori. AratÄƒ poveÈ™tile scrise È™i Ã®nregistrÄƒrile Ã®n care apare, iar unde se poate, o fotografie cu licenÈ›Äƒ liberÄƒ È™i linkuri spre Wikipedia È™i Goodreads.
- Fotografii mici lÃ¢ngÄƒ numele din distribuÈ›ie.
- Linkuri spre carte (Wikipedia, Goodreads) pe pagina poveÈ™tilor care au una.

### Changed
- Pagina autorului a devenit pagina omului: aratÄƒ È™i Ã®nregistrÄƒrile Ã®n care autorul joacÄƒ sau regizeazÄƒ.

## [1.3.0] - 2026-11-22

### Added
- O **variantÄƒ Ã®ntunecatÄƒ** pentru toate cele trei teme. PorneÈ™te singurÄƒ cÃ¢nd telefonul sau tableta e pe modul Ã®ntunecat, sau cÃ¢nd foloseÈ™ti extensia Dark Reader, care atunci lasÄƒ pagina Ã®n pace Ã®n loc s-o recoloreze.

### Fixed
- Cu modul Ã®ntunecat al browserului sau cu Dark Reader, culorile, bara de derulare È™i butoanele nu mai aratÄƒ stricat.

## [1.2.3] - 2026-11-22

### Changed
- Pe telefon apar acum È™i butoanele **ÃŽnapoi 15 secunde** È™i **ÃŽnainte 30 de secunde** din player.

### Fixed
- Bara de derulare din player merge cu degetul È™i pe iPhone È™i iPad: apeÈ™i oriunde pe ea ca sÄƒ sari acolo, sau o tragi. E mai groasÄƒ È™i mai uÈ™or de vÄƒzut, iar cÃ¢t È›ii degetul pe ea nu mai sare Ã®napoi.

## [1.2.2] - 2026-11-22

### Changed
- Pe prima paginÄƒ, **ExploreazÄƒ** stÄƒ acum lÃ¢ngÄƒ **Surprinde-mÄƒ!** È™i **Noapte bunÄƒ**, ca sÄƒ ajungi la toate poveÈ™tile È™i filtrele dintr-o apÄƒsare.

## [1.2.1] - 2026-11-22

### Changed
- Regulile catalogului sunt scrise acum È™i pentru cine lucreazÄƒ la proiect: intrÄƒ doar Ã®nregistrÄƒri jucate de actori, cu linkuri verificate È™i fÄƒrÄƒ date inventate.

## [1.2.0] - 2026-11-22

### Added
- **PoveÈ™ti noi:** catalogul ajunge la 931 de poveÈ™ti È™i 1070 de Ã®nregistrÄƒri din 13 surse gratuite È™i fÄƒrÄƒ reclame (plus canalele YouTube selectate), acoperind eTeatru (Teatrul NaÈ›ional Radiofonic), Arhiva Radio RomÃ¢nia, arhiva deschisÄƒ Culturalia (â€žPe undeâ€), discuri Electrecord È™i PoveÈ™ti Audio Vinil de pe Internet Archive, A Fost OdatÄƒ, Oameni mici È™i mari, Teatru Subtitrat, Teatru pe Vinil È™i Itsy Bitsy & Leon Magdan.
- **Redare audio directÄƒ** Ã®n playerul aplicaÈ›iei pentru fiÈ™iere MP3 de la eTeatru, Radio RomÃ¢nia, Culturalia, A Fost OdatÄƒ È™i Oameni mici È™i mari, cu derulare, reluare de unde ai rÄƒmas È™i temporizator cu stingere treptatÄƒ.
- **PaginÄƒ de autor**: poÈ›i apÄƒsa pe numele autorului pe pagina unei poveÈ™ti sau a unei Ã®nregistrÄƒri ca sÄƒ vezi toate poveÈ™tile lui Ã®ntr-un loc.
- **Genuri È™i filtre noi** Ã®n **ExploreazÄƒ**: **LegendÄƒ**, **Biografie** È™i filtrul de **Origine** (romÃ¢neascÄƒ, germanÄƒ, francezÄƒ, orientalÄƒ È™i altele).
- **Anul poveÈ™tii** lÃ¢ngÄƒ **Anul Ã®nregistrÄƒrii**, ca sÄƒ vezi separat cÃ¢nd a fost scrisÄƒ povestea È™i cÃ¢nd a fost jucatÄƒ la radio.
- **ColecÈ›ii noi** de discuri Electrecord È™i serii complete (*Zeii din Olimp*, *Andilandi*, *Cartea cu jucÄƒrii*, *Noapte bunÄƒ, copii!*, *RomÃ¢ni de poveste*, *Patrimoniu*, *Jules Verne â€“ Teatru Radiofonic*, *Misiunile lui Itsy È™i ale lui Bitsy*).

### Changed
- **ExploreazÄƒ** È™i paginile surselor Ã®ncarcÄƒ rezultatele Ã®n tranÈ™e de cÃ¢te 48, ca rÄƒsfoirea sÄƒ rÄƒmÃ¢nÄƒ rapidÄƒ È™i dupÄƒ extinderea catalogului.
- CÃ¢nd aceeaÈ™i Ã®nregistrare apare pe mai multe surse (eTeatru, Internet Archive, Radio RomÃ¢nia sau YouTube), toate oglinzile rÄƒmÃ¢n vizibile È™i pot fi pornite cu un click, cu buton â€žAltÄƒ sursÄƒâ€ direct Ã®n player Ã®n caz cÄƒ una nu merge; eventualele dubluri Ã®ncÄƒrcate separat primesc marcajul â€žPosibil duplicatâ€.

### Fixed
- CorectÄƒri de diacritice È™i distribuÈ›ii pe Ã®nregistrÄƒrile existente, completate cu distribuÈ›iile originale pentru spectacolele din 1958â€“2003.
- Verificarea paginilor de poveste nu mai presupune existenÈ›a obligatorie a listei de personaje atunci cÃ¢nd o poveste nu o are.

## [1.1.0] - 2026-11-22

### Added
- Pagina **Surse**, Ã®n meniul de sus, cu arhivele È™i canalele de unde vin poveÈ™tile È™i cu regulile dupÄƒ care intrÄƒ o poveste Ã®n catalog.
- **NoutÄƒÈ›i**: lista schimbÄƒrilor, deschisÄƒ din subsolul paginii.

### Changed
- Titlurile folosesc un font care are toate literele romÃ¢neÈ™ti, aÈ™a cÄƒ â€žÄƒâ€, â€žÈ™â€ È™i â€žÈ›â€ nu mai aratÄƒ altfel decÃ¢t restul literelor.
- Pe pagina **Ale mele**, poveÈ™tile È™i Ã®nregistrÄƒrile salvate stau Ã®ntr-o singurÄƒ listÄƒ, **Salvate**.
- **ExploreazÄƒ** aratÄƒ o singurÄƒ listÄƒ de rezultate, fÄƒrÄƒ comutatorul Ã®ntre poveÈ™ti È™i Ã®nregistrÄƒri.
- Prima paginÄƒ nu mai afiÈ™eazÄƒ cÃ¢te poveÈ™ti È™i Ã®nregistrÄƒri sunt.
- Raftul **Pentru seara asta** È™i pagina deschisÄƒ din **Vezi toate** aratÄƒ aceleaÈ™i poveÈ™ti liniÈ™tite, de la cea mai scurtÄƒ.
- Pe telefoanele Ã®nguste, butonul de limbÄƒ (EN/RO) se mutÄƒ Ã®n meniul **TemÄƒ**, ca meniul de sus sÄƒ Ã®ncapÄƒ pe ecran.
- ÃŽnregistrÄƒrile care n-au copertÄƒ la sursÄƒ aratÄƒ iniÈ›iala poveÈ™tii pe un fundal colorat, nu o formÄƒ de undÄƒ neagrÄƒ.
- Butoanele de filtre, etichetele È™i numele din distribuÈ›ie se apasÄƒ mai uÈ™or pe telefon.

### Fixed
- Pe pagina unei Ã®nregistrÄƒri, doar butonul principal devine **PauzÄƒ** cÃ¢t timp merge povestea. **De la Ã®nceput** rÄƒmÃ¢ne neschimbat.
- Listele lungi din filtre (autor, sursÄƒ, disc) Ã®ncap Ã®n panou È™i nu mai trebuie derulat Ã®ntr-o parte.
- CÃ¢t timp merge o poveste, playerul nu mai acoperÄƒ finalul panoului de filtre.
- Meniul de sus nu mai iese din ecran pe telefoanele mici È™i la unele lÄƒÈ›imi de tabletÄƒ.
- Pe telefon, butoanele **ÃŽnainte** È™i **UrmÄƒtoarea** de pe discuri, cu titluri lungi, nu mai ies din ecran.
- Enter Ã®n cÄƒutarea din **ExploreazÄƒ** nu mai È™terge filtrele alese.
- Butonul de ascultare merge din nou dupÄƒ ce o Ã®nregistrare n-a pornit.
- Coperta din player nu mai rÄƒmÃ¢ne goalÄƒ cÃ¢nd treci la altÄƒ poveste.
- O inimÄƒ sau o schimbare fÄƒcutÄƒ chiar Ã®nainte sÄƒ Ã®nchizi pagina se pÄƒstreazÄƒ.
- ÃŽn modul **Noapte bunÄƒ**, tastatura rÄƒmÃ¢ne Ã®n fereastra lui È™i revine unde era dupÄƒ Ã®nchidere. Un video YouTube rÄƒmÃ¢ne vizibil deasupra ecranului Ã®ntunecat, cum cer regulile YouTube.
- Cititoarele de ecran aud numele butoanelor din meniul de sus pe telefon, nu mai citesc toatÄƒ lista la fiecare filtru È™i pornesc de la Ã®nceputul paginii dupÄƒ fiecare schimbare de paginÄƒ.

### Removed
- Filtrul **ProducÈ›ii bogate** È™i ordonarea dupÄƒ producÈ›ie. Spuneau acelaÈ™i lucru ca filtrul **Interpretare**, doar mai neclar.
- Lista de surse din subsolul paginii. Sursele au acum pagina lor.

## [1.0.0] - 2026-11-22

### Added
- BibliotecÄƒ de poveÈ™ti audio Ã®n limba romÃ¢nÄƒ: teatru radiofonic È™i discuri de poveÈ™ti publicate pe Internet Archive È™i YouTube.
- **PoveÈ™ti noi:** 62 de poveÈ™ti, Ã®n 73 de Ã®nregistrÄƒri, cele mai multe de pe discuri Electrecord digitizate.
- CÄƒutare care merge È™i fÄƒrÄƒ diacritice, È™i cu mici greÈ™eli de scriere, plus filtre È™i mai multe feluri de ordonare.
- Player Ã®n paginÄƒ, care È›ine minte unde ai rÄƒmas, È™i modul **Noapte bunÄƒ**, cu temporizator.
- Favorite, lista **De ascultat** È™i istoric, pÄƒstrate Ã®n browser.
- Voturi de la 1 la 5 stele, comune tuturor vizitatorilor.
- Trei teme (ClasicÄƒ, BÄƒieÈ›i, Fete) È™i interfaÈ›Äƒ Ã®n romÃ¢nÄƒ sau Ã®n englezÄƒ.
