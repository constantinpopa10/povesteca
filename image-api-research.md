# Credite API ChatGPT și generare imagini Cloudflare

Verificat în documentația oficială la 10 decembrie 2026. Nu au fost trimise cereri de generare și nu a fost verificată eligibilitatea vreunui cont.

## Pe scurt

- **ChatGPT Plus nu include credite API** prin beneficiul descris de OpenAI. Anumite abonamente plătite **Pro și Business** pot primi credite promoționale API, dar trebuie să fie eligibile și activate; disponibilitatea depinde inclusiv de țară și cohortă. Facturarea ChatGPT și API rămâne separată.
- **Cloudflare Workers AI are o alocare gratuită de 10.000 neuroni/zi**, utilizabilă inclusiv pentru modele de generare imagini disponibile în planul Free. Nu este un API de imagini nelimitat; limita este comună consumului Workers AI și se resetează la 00:00 UTC.

## OpenAI: abonamentul versus API

[OpenAI: facturare ChatGPT și API](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform) explică faptul că sunt produse cu facturare și solduri separate. Generarea de imagini în aplicația ChatGPT, în limitele abonamentului, nu înseamnă acces nelimitat la API pentru o aplicație proprie. [ChatGPT Plus](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus) menționează explicit că utilizarea API este separată și facturată independent.

### Beneficiul actual pentru abonații eligibili

Conform [OpenAI: credite API pentru abonamente eligibile](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions):

| Plan eligibil | Alocare pentru o perioadă lunară completă |
| --- | --- |
| Pro 100 / 200 / 500 | respectiv 100 / 200 / 500 USD |
| Business Standard | 20 USD per loc plătit, în fondul comun al workspace-ului |
| Business Premium | 100 USD per loc plătit, în fondul comun al workspace-ului |
| Plafon Business | maximum 500 USD/workspace/perioadă lunară |

Plus și abonamentele trial gratuite nu sunt eligibile; Enterprise, Edu și locurile legacy Codex nu sunt stabilite ca eligibile. Abonamentul plătit eligibil trebuie să fie activ de cel puțin șapte zile. Pentru Business plătit anual în avans, alocarea anuală este acordată odată, cu plafon de 6.000 USD/an. Prima alocare este proporțională cu perioada rămasă; alocările nefolosite expiră la sfârșitul perioadei de facturare și nu se reportează. Beneficiul se poate modifica sau elimina.

Activarea se face din **Settings → Billing** în ChatGPT sau din Billing în API Platform, selectând organizația API corectă. Este necesar același e-mail și proprietate asupra abonamentului/workspace-ului și organizației API, plus drepturi de administrare a facturării. Creditele nu se transferă între organizații; deconectarea revocă imediat soldul promoțional nefolosit și poate împiedica reconectarea până la sfârșitul perioadei. Verificați suma și organizația înainte de confirmare. După activare, verificați [Credit grants](https://platform.openai.com/settings/organization/billing/credit-grants).

Creditele acoperă inclusiv utilizarea **Images API**, la tarifele API aplicabile; nu măresc limitele ChatGPT. Un grant promoțional activ nu necesită adăugarea unei metode de plată API, dar nu elimină rate limits sau restricțiile modelului. Dacă se epuizează, se consumă eventualele credite cumpărate; fără sold, cererile eșuează cu 429. Reîncărcarea automată sau creditele cumpărate pot genera costuri. Tarifele și disponibilitatea modelelor se verifică în [OpenAI API pricing](https://openai.com/api/pricing/) și [limitele organizației](https://platform.openai.com/settings/organization/limits).

**Incertitudine:** eligibilitatea și suma efectivă pentru un cont nu pot fi deduse doar din numele abonamentului: OpenAI menționează disponibilitatea pe țări și cohorte; verificați oferta în cont și grantul emis. O pagină [Business overview](https://help.openai.com/en/articles/8792828-chatgpt-business-overview) încă afirmă generic că Business nu include utilizare API; articolul specific beneficiului descrie promoția pentru workspace-uri eligibile, fără a schimba separarea facturării. Nu presupuneți că orice abonat Business primește automat credite.

## Cloudflare Workers AI: imagini prin API

[Prețurile Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) arată 10.000 neuroni/zi gratuit, atât pe Workers Free, cât și pe Paid. Pe Free, după epuizarea alocării, operațiile ulterioare eșuează; pe Paid, consumul suplimentar costă 0,011 USD/1.000 neuroni, pe lângă costul planului Workers Paid, care [pornește de la 5 USD/lună](https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/). Alte servicii folosite în arhitectură pot avea propriile limite și costuri. Unele modele cer metodă de plată; lista curentă se află pe pagina de prețuri.

Exemplu de model găzduit de Cloudflare: [`@cf/black-forest-labs/flux-1-schnell`](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/). Pagina documentează apel REST autentificat cu **Cloudflare account ID** și **API token**, respectiv utilizarea printr-un Worker; răspunsul conține imaginea în Base64. Promptul are 1–2.048 caractere; `steps` implicit 4, maximum 8. Pagina indică zero data retention și trimite la termenii/licența furnizorului modelului: verificați-i pentru utilizarea vizată. Nu expuneți tokenul în codul client public.

Pentru FLUX.1 Schnell, tabelul de prețuri indică **4,80 neuroni per tile 512×512** și **9,60 neuroni per pas**. Aceste unități nu sunt o cotă fixă de imagini pe zi: costul depinde de parametrii reali și de modul concret de calcul. Documentația consultată nu precizează suficient formula de combinare a celor două componente pentru a garanta un număr de imagini/zi; verificați consumul în dashboard după o încercare autorizată. Alocarea este împărțită cu celelalte modele Workers AI, inclusiv inferențele din dezvoltare locală.

[Limitele Workers AI](https://developers.cloudflare.com/workers-ai/platform/limits/) indică în mod implicit **720 cereri/minut pentru text-to-image**, cu excepții pe model. Aceasta este o limită de rată separată de bugetul zilnic, nu o garanție de capacitate sau de 720 imagini gratuite/minut. [Erorile documentate](https://developers.cloudflare.com/workers-ai/platform/errors/) includ 429/3036 pentru epuizarea alocării gratuite și 429/3040 pentru lipsă temporară de capacitate.

**Incertitudini practice:** accesul efectiv al contului, calitatea, latența, costul real per imagine și eventuale restricții de regiune nu au fost testate. Modelul Schnell nu apare pe lista modelelor cu metodă de plată obligatorie la data verificării, însă disponibilitatea și prețurile se pot schimba. Verificați schema și pagina modelului înainte de integrare și monitorizați bugetul.