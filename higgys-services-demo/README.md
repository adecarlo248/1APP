# Higgy's Services — demo

Static demo of a rebuilt Higgy's Services site. **Demo by 1APP — not the live site.**

Live path after deploy: https://use1app.com/higgys-services-demo/

The current site at https://www.higgysservices.com/ is unchanged. This folder does not touch DNS or the use1app.com CNAME.

## Open locally

```
cd higgys-services-demo
python3 -m http.server 8765
```

Then open http://localhost:8765/

## Notes

- Relative paths only, so the folder works under `/higgys-services-demo/`.
- The quote form validates in the browser and shows a thank-you state. It does not submit anywhere.
- `llms.txt` lists the owner, NAP, hours, service area, all 32 services, and services this business does not offer.
- Book a free assessment opens the existing LeadConnector calendar in a new tab.
- Pages are `noindex,nofollow`.
