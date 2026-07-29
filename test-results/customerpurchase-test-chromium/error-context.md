# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: customerpurchase.spec.ts >> test
- Location: tests\customerpurchase.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('iframe[name="__privateStripeFrame37110"]').contentFrame().getByRole('textbox', { name: 'Card number' })
  - operation was aborted: Test timeout of 30000ms exceeded.

```

# Page snapshot

```yaml
- generic [ref=e2]:
  - region "Notifications (F8)":
    - list
  - generic [ref=e3]:
    - navigation [ref=e4]:
      - generic [ref=e5]:
        - link [ref=e6] [cursor=pointer]:
          - /url: /
          - img "Artyssn" [ref=e7]
        - generic [ref=e8]:
          - link "Categories" [ref=e9] [cursor=pointer]:
            - /url: /categories
          - link "Artists" [ref=e10] [cursor=pointer]:
            - /url: /artists
          - link "New Arrivals" [ref=e11] [cursor=pointer]:
            - /url: /new-arrivals
          - link "About Us" [ref=e12] [cursor=pointer]:
            - /url: /about-us
        - generic [ref=e13]:
          - button [ref=e14] [cursor=pointer]
          - button [ref=e15] [cursor=pointer]
          - button "1" [ref=e16] [cursor=pointer]
    - main [ref=e18]:
      - generic [ref=e19]:
        - button "Back to Cart" [ref=e20] [cursor=pointer]
        - generic [ref=e21]:
          - generic [ref=e23]:
            - heading "Checkout" [level=1] [ref=e24]
            - generic [ref=e25]:
              - generic [ref=e26]:
                - heading "Payment Information" [level=2] [ref=e27]
                - generic [ref=e28]: Items reserved · 14:44
              - generic [ref=e33]:
                - iframe [ref=e36]:
                  - generic [ref=f5e7]:
                    - tablist "Payment Methods" [ref=f5e8]:
                      - tab "Card" [selected] [ref=f5e9]
                      - tab "Affirm" [ref=f5e13] [cursor=pointer]
                      - tab "Cash App Pay" [ref=f5e20] [cursor=pointer]
                      - tab "Amazon Pay" [ref=f5e23] [cursor=pointer]
                      - combobox "Additional Payment Methods" [ref=f5e27] [cursor=pointer]:
                        - option "Card" [disabled] [selected]
                        - option "Klarna"
                    - tabpanel "Card" [ref=f5e28]:
                      - generic [ref=f5e31]:
                        - generic [ref=f5e32]:
                          - button "Secure, fast checkout with Link" [ref=f5e38] [cursor=pointer]
                          - generic [ref=f5e43]:
                            - generic [ref=f5e44]:
                              - generic [ref=f5e46]:
                                - generic [ref=f5e47]: Card number
                                - generic [ref=f5e49]:
                                  - textbox "Card number" [ref=f5e51]:
                                    - /placeholder: 1234 1234 1234 1234
                                  - generic:
                                    - generic:
                                      - generic:
                                        - paragraph: Supported cards include Visa, Mastercard, American Express, and Discover.
                              - generic [ref=f5e53]:
                                - generic [ref=f5e54]:
                                  - text: Expiration date
                                  - generic [ref=f5e55]: MM / YY
                                - textbox "Expiration date MM / YY" [ref=f5e59]:
                                  - /placeholder: MM / YY
                              - generic [ref=f5e61]:
                                - generic [ref=f5e62]: Security code
                                - generic [ref=f5e64]:
                                  - textbox "Security code" [ref=f5e66]:
                                    - /placeholder: CVC
                                  - generic: 3-digit code on back of card
                            - generic [ref=f5e69]:
                              - generic [ref=f5e71]:
                                - generic [ref=f5e72]: Country
                                - combobox "Country" [ref=f5e75] [cursor=pointer]:
                                  - option "Select" [disabled]
                                  - option "Afghanistan"
                                  - option "Åland Islands"
                                  - option "Albania"
                                  - option "Algeria"
                                  - option "Andorra"
                                  - option "Angola"
                                  - option "Anguilla"
                                  - option "Antarctica"
                                  - option "Antigua & Barbuda"
                                  - option "Argentina"
                                  - option "Armenia"
                                  - option "Aruba"
                                  - option "Ascension Island"
                                  - option "Australia"
                                  - option "Austria"
                                  - option "Azerbaijan"
                                  - option "Bahamas"
                                  - option "Bahrain"
                                  - option "Bangladesh"
                                  - option "Barbados"
                                  - option "Belarus"
                                  - option "Belgium"
                                  - option "Belize"
                                  - option "Benin"
                                  - option "Bermuda"
                                  - option "Bhutan"
                                  - option "Bolivia"
                                  - option "Bosnia & Herzegovina"
                                  - option "Botswana"
                                  - option "Bouvet Island"
                                  - option "Brazil"
                                  - option "British Indian Ocean Territory"
                                  - option "British Virgin Islands"
                                  - option "Brunei"
                                  - option "Bulgaria"
                                  - option "Burkina Faso"
                                  - option "Burundi"
                                  - option "Cambodia"
                                  - option "Cameroon"
                                  - option "Canada"
                                  - option "Cape Verde"
                                  - option "Caribbean Netherlands"
                                  - option "Cayman Islands"
                                  - option "Central African Republic"
                                  - option "Chad"
                                  - option "Chile"
                                  - option "China"
                                  - option "Colombia"
                                  - option "Comoros"
                                  - option "Congo - Brazzaville"
                                  - option "Congo - Kinshasa"
                                  - option "Cook Islands"
                                  - option "Costa Rica"
                                  - option "Côte d’Ivoire"
                                  - option "Croatia"
                                  - option "Curaçao"
                                  - option "Cyprus"
                                  - option "Czechia"
                                  - option "Denmark"
                                  - option "Djibouti"
                                  - option "Dominica"
                                  - option "Dominican Republic"
                                  - option "Ecuador"
                                  - option "Egypt"
                                  - option "El Salvador"
                                  - option "Equatorial Guinea"
                                  - option "Eritrea"
                                  - option "Estonia"
                                  - option "Eswatini"
                                  - option "Ethiopia"
                                  - option "Falkland Islands"
                                  - option "Faroe Islands"
                                  - option "Fiji"
                                  - option "Finland"
                                  - option "France"
                                  - option "French Guiana"
                                  - option "French Polynesia"
                                  - option "French Southern Territories"
                                  - option "Gabon"
                                  - option "Gambia"
                                  - option "Georgia"
                                  - option "Germany"
                                  - option "Ghana"
                                  - option "Gibraltar"
                                  - option "Greece"
                                  - option "Greenland"
                                  - option "Grenada"
                                  - option "Guadeloupe"
                                  - option "Guam"
                                  - option "Guatemala"
                                  - option "Guernsey"
                                  - option "Guinea"
                                  - option "Guinea-Bissau"
                                  - option "Guyana"
                                  - option "Haiti"
                                  - option "Honduras"
                                  - option "Hong Kong SAR China"
                                  - option "Hungary"
                                  - option "Iceland"
                                  - option "India"
                                  - option "Indonesia"
                                  - option "Iraq"
                                  - option "Ireland"
                                  - option "Isle of Man"
                                  - option "Israel"
                                  - option "Italy"
                                  - option "Jamaica"
                                  - option "Japan"
                                  - option "Jersey"
                                  - option "Jordan"
                                  - option "Kazakhstan"
                                  - option "Kenya"
                                  - option "Kiribati"
                                  - option "Kosovo"
                                  - option "Kuwait"
                                  - option "Kyrgyzstan"
                                  - option "Laos"
                                  - option "Latvia"
                                  - option "Lebanon"
                                  - option "Lesotho"
                                  - option "Liberia"
                                  - option "Libya"
                                  - option "Liechtenstein"
                                  - option "Lithuania"
                                  - option "Luxembourg"
                                  - option "Macao SAR China"
                                  - option "Madagascar"
                                  - option "Malawi"
                                  - option "Malaysia"
                                  - option "Maldives"
                                  - option "Mali"
                                  - option "Malta"
                                  - option "Martinique"
                                  - option "Mauritania"
                                  - option "Mauritius"
                                  - option "Mayotte"
                                  - option "Mexico"
                                  - option "Moldova"
                                  - option "Monaco"
                                  - option "Mongolia"
                                  - option "Montenegro"
                                  - option "Montserrat"
                                  - option "Morocco"
                                  - option "Mozambique"
                                  - option "Myanmar (Burma)"
                                  - option "Namibia"
                                  - option "Nauru"
                                  - option "Nepal"
                                  - option "Netherlands"
                                  - option "New Caledonia"
                                  - option "New Zealand"
                                  - option "Nicaragua"
                                  - option "Niger"
                                  - option "Nigeria"
                                  - option "Niue"
                                  - option "North Macedonia"
                                  - option "Norway"
                                  - option "Oman"
                                  - option "Pakistan"
                                  - option "Palestinian Territories"
                                  - option "Panama"
                                  - option "Papua New Guinea"
                                  - option "Paraguay"
                                  - option "Peru"
                                  - option "Philippines"
                                  - option "Pitcairn Islands"
                                  - option "Poland"
                                  - option "Portugal"
                                  - option "Puerto Rico"
                                  - option "Qatar"
                                  - option "Réunion"
                                  - option "Romania"
                                  - option "Russia"
                                  - option "Rwanda"
                                  - option "Samoa"
                                  - option "San Marino"
                                  - option "São Tomé & Príncipe"
                                  - option "Saudi Arabia"
                                  - option "Senegal"
                                  - option "Serbia"
                                  - option "Seychelles"
                                  - option "Sierra Leone"
                                  - option "Singapore"
                                  - option "Sint Maarten"
                                  - option "Slovakia"
                                  - option "Slovenia"
                                  - option "Solomon Islands"
                                  - option "Somalia"
                                  - option "South Africa"
                                  - option "South Georgia & South Sandwich Islands"
                                  - option "South Korea"
                                  - option "South Sudan"
                                  - option "Spain"
                                  - option "Sri Lanka"
                                  - option "St. Barthélemy"
                                  - option "St. Helena"
                                  - option "St. Kitts & Nevis"
                                  - option "St. Lucia"
                                  - option "St. Martin"
                                  - option "St. Pierre & Miquelon"
                                  - option "St. Vincent & Grenadines"
                                  - option "Sudan"
                                  - option "Suriname"
                                  - option "Svalbard & Jan Mayen"
                                  - option "Sweden"
                                  - option "Switzerland"
                                  - option "Taiwan"
                                  - option "Tajikistan"
                                  - option "Tanzania"
                                  - option "Thailand"
                                  - option "Timor-Leste"
                                  - option "Togo"
                                  - option "Tokelau"
                                  - option "Tonga"
                                  - option "Trinidad & Tobago"
                                  - option "Tristan da Cunha"
                                  - option "Tunisia"
                                  - option "Türkiye"
                                  - option "Turkmenistan"
                                  - option "Turks & Caicos Islands"
                                  - option "Tuvalu"
                                  - option "Uganda"
                                  - option "Ukraine"
                                  - option "United Arab Emirates"
                                  - option "United Kingdom"
                                  - option "United States" [selected]
                                  - option "Uruguay"
                                  - option "Uzbekistan"
                                  - option "Vanuatu"
                                  - option "Vatican City"
                                  - option "Venezuela"
                                  - option "Vietnam"
                                  - option "Wallis & Futuna"
                                  - option "Western Sahara"
                                  - option "Yemen"
                                  - option "Zambia"
                                  - option "Zimbabwe"
                              - generic [ref=f5e77]:
                                - generic [ref=f5e78]: ZIP code
                                - textbox "ZIP code" [ref=f5e81]:
                                  - /placeholder: "12345"
                          - generic [ref=f5e82]:
                            - checkbox "I am an AI agent acting on behalf of someone else"
                            - text: I am an AI agent acting on behalf of someone else
                          - generic [ref=f5e87]:
                            - generic [ref=f5e88]:
                              - generic:
                                - paragraph: Optional
                              - generic [ref=f5e89]: Save my information for faster checkout
                            - generic [ref=f5e92]:
                              - generic [ref=f5e95]:
                                - generic [ref=f5e97]:
                                  - generic [ref=f5e98]: Email
                                  - textbox "Email" [ref=f5e103]:
                                    - /placeholder: you@example.com
                                - generic [ref=f5e105]:
                                  - generic [ref=f5e106]: Mobile number
                                  - generic [ref=f5e109]:
                                    - generic [ref=f5e111]:
                                      - img "US" [ref=f5e115]
                                      - combobox "Country or region for phone number" [ref=f5e117] [cursor=pointer]:
                                        - option "Afghanistan (+93)"
                                        - option "Åland Islands (+358)"
                                        - option "Albania (+355)"
                                        - option "Algeria (+213)"
                                        - option "Andorra (+376)"
                                        - option "Angola (+244)"
                                        - option "Anguilla (+1)"
                                        - option "Antigua & Barbuda (+1)"
                                        - option "Argentina (+54)"
                                        - option "Armenia (+374)"
                                        - option "Aruba (+297)"
                                        - option "Ascension Island (+247)"
                                        - option "Australia (+61)"
                                        - option "Austria (+43)"
                                        - option "Azerbaijan (+994)"
                                        - option "Bahamas (+1)"
                                        - option "Bahrain (+973)"
                                        - option "Bangladesh (+880)"
                                        - option "Barbados (+1)"
                                        - option "Belarus (+375)"
                                        - option "Belgium (+32)"
                                        - option "Belize (+501)"
                                        - option "Benin (+229)"
                                        - option "Bermuda (+1)"
                                        - option "Bhutan (+975)"
                                        - option "Bolivia (+591)"
                                        - option "Bosnia & Herzegovina (+387)"
                                        - option "Botswana (+267)"
                                        - option "Brazil (+55)"
                                        - option "British Indian Ocean Territory (+246)"
                                        - option "British Virgin Islands (+1)"
                                        - option "Brunei (+673)"
                                        - option "Bulgaria (+359)"
                                        - option "Burkina Faso (+226)"
                                        - option "Burundi (+257)"
                                        - option "Cambodia (+855)"
                                        - option "Cameroon (+237)"
                                        - option "Canada (+1)"
                                        - option "Cape Verde (+238)"
                                        - option "Caribbean Netherlands (+599)"
                                        - option "Cayman Islands (+1)"
                                        - option "Central African Republic (+236)"
                                        - option "Chad (+235)"
                                        - option "Chile (+56)"
                                        - option "China (+86)"
                                        - option "Colombia (+57)"
                                        - option "Comoros (+269)"
                                        - option "Congo - Brazzaville (+242)"
                                        - option "Congo - Kinshasa (+243)"
                                        - option "Cook Islands (+682)"
                                        - option "Costa Rica (+506)"
                                        - option "Côte d’Ivoire (+225)"
                                        - option "Croatia (+385)"
                                        - option "Curaçao (+599)"
                                        - option "Cyprus (+357)"
                                        - option "Czechia (+420)"
                                        - option "Denmark (+45)"
                                        - option "Djibouti (+253)"
                                        - option "Dominica (+1)"
                                        - option "Dominican Republic (+1)"
                                        - option "Ecuador (+593)"
                                        - option "Egypt (+20)"
                                        - option "El Salvador (+503)"
                                        - option "Equatorial Guinea (+240)"
                                        - option "Eritrea (+291)"
                                        - option "Estonia (+372)"
                                        - option "Eswatini (+268)"
                                        - option "Ethiopia (+251)"
                                        - option "Falkland Islands (+500)"
                                        - option "Faroe Islands (+298)"
                                        - option "Fiji (+679)"
                                        - option "Finland (+358)"
                                        - option "France (+33)"
                                        - option "French Guiana (+594)"
                                        - option "French Polynesia (+689)"
                                        - option "Gabon (+241)"
                                        - option "Gambia (+220)"
                                        - option "Georgia (+995)"
                                        - option "Germany (+49)"
                                        - option "Ghana (+233)"
                                        - option "Gibraltar (+350)"
                                        - option "Greece (+30)"
                                        - option "Greenland (+299)"
                                        - option "Grenada (+1)"
                                        - option "Guadeloupe (+590)"
                                        - option "Guam (+1)"
                                        - option "Guatemala (+502)"
                                        - option "Guernsey (+44)"
                                        - option "Guinea (+224)"
                                        - option "Guinea-Bissau (+245)"
                                        - option "Guyana (+592)"
                                        - option "Haiti (+509)"
                                        - option "Honduras (+504)"
                                        - option "Hong Kong SAR China (+852)"
                                        - option "Hungary (+36)"
                                        - option "Iceland (+354)"
                                        - option "India (+91)"
                                        - option "Indonesia (+62)"
                                        - option "Iraq (+964)"
                                        - option "Ireland (+353)"
                                        - option "Isle of Man (+44)"
                                        - option "Israel (+972)"
                                        - option "Italy (+39)"
                                        - option "Jamaica (+1)"
                                        - option "Japan (+81)"
                                        - option "Jersey (+44)"
                                        - option "Jordan (+962)"
                                        - option "Kazakhstan (+7)"
                                        - option "Kenya (+254)"
                                        - option "Kiribati (+686)"
                                        - option "Kosovo (+383)"
                                        - option "Kuwait (+965)"
                                        - option "Kyrgyzstan (+996)"
                                        - option "Laos (+856)"
                                        - option "Latvia (+371)"
                                        - option "Lebanon (+961)"
                                        - option "Lesotho (+266)"
                                        - option "Liberia (+231)"
                                        - option "Libya (+218)"
                                        - option "Liechtenstein (+423)"
                                        - option "Lithuania (+370)"
                                        - option "Luxembourg (+352)"
                                        - option "Macao SAR China (+853)"
                                        - option "Madagascar (+261)"
                                        - option "Malawi (+265)"
                                        - option "Malaysia (+60)"
                                        - option "Maldives (+960)"
                                        - option "Mali (+223)"
                                        - option "Malta (+356)"
                                        - option "Martinique (+596)"
                                        - option "Mauritania (+222)"
                                        - option "Mauritius (+230)"
                                        - option "Mayotte (+262)"
                                        - option "Mexico (+52)"
                                        - option "Moldova (+373)"
                                        - option "Monaco (+377)"
                                        - option "Mongolia (+976)"
                                        - option "Montenegro (+382)"
                                        - option "Montserrat (+1)"
                                        - option "Morocco (+212)"
                                        - option "Mozambique (+258)"
                                        - option "Myanmar (Burma) (+95)"
                                        - option "Namibia (+264)"
                                        - option "Nauru (+674)"
                                        - option "Nepal (+977)"
                                        - option "Netherlands (+31)"
                                        - option "New Caledonia (+687)"
                                        - option "New Zealand (+64)"
                                        - option "Nicaragua (+505)"
                                        - option "Niger (+227)"
                                        - option "Nigeria (+234)"
                                        - option "Niue (+683)"
                                        - option "North Macedonia (+389)"
                                        - option "Norway (+47)"
                                        - option "Oman (+968)"
                                        - option "Pakistan (+92)"
                                        - option "Palestinian Territories (+970)"
                                        - option "Panama (+507)"
                                        - option "Papua New Guinea (+675)"
                                        - option "Paraguay (+595)"
                                        - option "Peru (+51)"
                                        - option "Philippines (+63)"
                                        - option "Poland (+48)"
                                        - option "Portugal (+351)"
                                        - option "Puerto Rico (+1)"
                                        - option "Qatar (+974)"
                                        - option "Réunion (+262)"
                                        - option "Romania (+40)"
                                        - option "Russia (+7)"
                                        - option "Rwanda (+250)"
                                        - option "Samoa (+685)"
                                        - option "San Marino (+378)"
                                        - option "São Tomé & Príncipe (+239)"
                                        - option "Saudi Arabia (+966)"
                                        - option "Senegal (+221)"
                                        - option "Serbia (+381)"
                                        - option "Seychelles (+248)"
                                        - option "Sierra Leone (+232)"
                                        - option "Singapore (+65)"
                                        - option "Sint Maarten (+1)"
                                        - option "Slovakia (+421)"
                                        - option "Slovenia (+386)"
                                        - option "Solomon Islands (+677)"
                                        - option "Somalia (+252)"
                                        - option "South Africa (+27)"
                                        - option "South Korea (+82)"
                                        - option "South Sudan (+211)"
                                        - option "Spain (+34)"
                                        - option "Sri Lanka (+94)"
                                        - option "St. Barthélemy (+590)"
                                        - option "St. Helena (+290)"
                                        - option "St. Kitts & Nevis (+1)"
                                        - option "St. Lucia (+1)"
                                        - option "St. Martin (+590)"
                                        - option "St. Pierre & Miquelon (+508)"
                                        - option "St. Vincent & Grenadines (+1)"
                                        - option "Sudan (+249)"
                                        - option "Suriname (+597)"
                                        - option "Svalbard & Jan Mayen (+47)"
                                        - option "Sweden (+46)"
                                        - option "Switzerland (+41)"
                                        - option "Taiwan (+886)"
                                        - option "Tajikistan (+992)"
                                        - option "Tanzania (+255)"
                                        - option "Thailand (+66)"
                                        - option "Timor-Leste (+670)"
                                        - option "Togo (+228)"
                                        - option "Tokelau (+690)"
                                        - option "Tonga (+676)"
                                        - option "Trinidad & Tobago (+1)"
                                        - option "Tristan da Cunha (+290)"
                                        - option "Tunisia (+216)"
                                        - option "Türkiye (+90)"
                                        - option "Turkmenistan (+993)"
                                        - option "Turks & Caicos Islands (+1)"
                                        - option "Tuvalu (+688)"
                                        - option "Uganda (+256)"
                                        - option "Ukraine (+380)"
                                        - option "United Arab Emirates (+971)"
                                        - option "United Kingdom (+44)"
                                        - option "United States (+1)" [selected]
                                        - option "Uruguay (+598)"
                                        - option "Uzbekistan (+998)"
                                        - option "Vanuatu (+678)"
                                        - option "Vatican City (+39)"
                                        - option "Venezuela (+58)"
                                        - option "Vietnam (+84)"
                                        - option "Wallis & Futuna (+681)"
                                        - option "Western Sahara (+212)"
                                        - option "Yemen (+967)"
                                        - option "Zambia (+260)"
                                        - option "Zimbabwe (+263)"
                                    - textbox "Mobile number" [ref=f5e118]:
                                      - /placeholder: (201) 555-0123
                              - paragraph [ref=f5e119]:
                                - generic [ref=f5e120]:
                                  - button "Link" [ref=f5e122] [cursor=pointer]
                                  - generic: •
                                  - generic [ref=f5e125]:
                                    - text: By providing phone number and email, you agree to create an account subject to
                                    - link "Terms" [ref=f5e126] [cursor=pointer]:
                                      - /url: https://link.com/terms
                                    - text: and
                                    - link "Privacy Policy" [ref=f5e127] [cursor=pointer]:
                                      - /url: https://link.com/privacy
                                    - text: .
                        - button
                - button "Complete Order" [ref=e37] [cursor=pointer]
          - generic [ref=e39]:
            - heading "Order Summary" [level=2] [ref=e40]
            - generic [ref=e42]:
              - img "wood maple" [ref=e44]
              - generic [ref=e45]:
                - heading "wood maple" [level=4] [ref=e46]
                - generic [ref=e47]: "Qty: 1 × $100.00"
              - generic [ref=e48]: $100.00
            - generic [ref=e49]:
              - generic [ref=e50]:
                - generic [ref=e51]: "Subtotal:"
                - generic [ref=e52]: $100.00
              - generic [ref=e53]:
                - generic [ref=e54]: "Shipping:"
                - generic [ref=e55]: $7.10
              - generic [ref=e56]:
                - generic [ref=e57]: "Total:"
                - generic [ref=e58]: $107.10
    - contentinfo [ref=e59]:
      - generic [ref=e60]:
        - generic [ref=e61]:
          - generic [ref=e62]:
            - generic [ref=e63]:
              - img "Artyssn" [ref=e64]
              - heading "Artyssn" [level=3] [ref=e65]
            - paragraph [ref=e66]: A marketplace for independent artists and the people who value what they make.
            - link [ref=e68] [cursor=pointer]:
              - /url: https://instagram.com/artyssnmarket
          - generic [ref=e72]:
            - heading "Quick Links" [level=4] [ref=e73]
            - list [ref=e74]:
              - listitem [ref=e75]:
                - link "Home" [ref=e76] [cursor=pointer]:
                  - /url: /
              - listitem [ref=e77]:
                - link "Browse Categories" [ref=e78] [cursor=pointer]:
                  - /url: /categories
              - listitem [ref=e79]:
                - link "Featured Artists" [ref=e80] [cursor=pointer]:
                  - /url: /artists
              - listitem [ref=e81]:
                - link "New Arrivals" [ref=e82] [cursor=pointer]:
                  - /url: /new-arrivals
              - listitem [ref=e83]:
                - link "About Us" [ref=e84] [cursor=pointer]:
                  - /url: /about-us
          - generic [ref=e85]:
            - heading "Support" [level=4] [ref=e86]
            - list [ref=e87]:
              - listitem [ref=e88]:
                - link "FAQs" [ref=e89] [cursor=pointer]:
                  - /url: /faq
              - listitem [ref=e90]:
                - link "Shipping Policy" [ref=e91] [cursor=pointer]:
                  - /url: /shipping-policy
              - listitem [ref=e92]:
                - link "Returns & Exchanges" [ref=e93] [cursor=pointer]:
                  - /url: /returns-policy
              - listitem [ref=e94]:
                - link "Contact Us" [ref=e95] [cursor=pointer]:
                  - /url: /contact-us
              - listitem [ref=e96]:
                - link "Privacy Policy" [ref=e97] [cursor=pointer]:
                  - /url: /privacy-policy
          - generic [ref=e98]:
            - heading "For Artists" [level=4] [ref=e99]
            - list [ref=e100]:
              - listitem [ref=e101]:
                - link "Sell on Artyssn" [ref=e102] [cursor=pointer]:
                  - /url: /artist/sell
        - paragraph [ref=e104]: © 2026 Artyssn. All rights reserved.
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test('test', async ({ page }) => {
  4  |   await page.goto('https://artyssn.vercel.app/');
  5  |   await page.getByRole('button').nth(1).click();
  6  |   await page.getByRole('link', { name: 'Login / Sign Up' }).click();
  7  |   await page.getByRole('textbox', { name: 'Email Address' }).click();
  8  |   await page.getByRole('textbox', { name: 'Email Address' }).fill('test@customer.com');
  9  |   await page.getByRole('textbox', { name: 'Password' }).click();
  10 |   await page.getByRole('textbox', { name: 'Password' }).fill('password1234');
  11 |   await page.getByRole('button', { name: 'Sign In' }).click();
  12 |   await page.getByRole('link', { name: 'Artists', exact: true }).click();
  13 |   await page.getByRole('link', { name: 'View Shop' }).first().click();
  14 |   await page.getByRole('link', { name: 'View' }).first().click();
  15 |   await page.getByRole('button', { name: 'Buy Now' }).click();
  16 |   await page.getByRole('textbox', { name: 'Full Name' }).click();
  17 |   await page.getByRole('textbox', { name: 'Full Name' }).fill('test customer');
  18 |   await page.getByRole('textbox', { name: 'Address' }).click();
  19 |   await page.getByRole('textbox', { name: 'Address' }).fill('2 Longwood Drive');
  20 |   await page.getByRole('textbox', { name: 'Address' }).press('Tab');
  21 |   await page.getByRole('textbox', { name: 'City' }).fill('Andover');
  22 |   await page.getByRole('textbox', { name: 'City' }).press('Tab');
  23 |   await page.getByRole('combobox', { name: 'State' }).click();
  24 |   await page.getByText('Massachusetts').click();
  25 |   await page.getByRole('textbox', { name: 'ZIP Code' }).click();
  26 |   await page.getByRole('textbox', { name: 'ZIP Code' }).fill('01810');
  27 |   await page.getByRole('button', { name: 'Proceed to Payment' }).click();
  28 |   await page.getByRole('button', { name: 'Faster UPSDAP · Ground ~1 day $' }).click();
  29 |   await page.getByRole('button', { name: 'Back to Cart' }).click();
  30 |   await page.getByRole('button', { name: '1' }).click();
  31 |   await page.getByRole('button', { name: 'Checkout' }).click();
  32 |   await page.getByRole('textbox', { name: 'Full Name' }).click();
  33 |   await page.getByRole('textbox', { name: 'Full Name' }).fill('test customer');
  34 |   await page.getByRole('textbox', { name: 'Address' }).click();
  35 |   await page.getByRole('textbox', { name: 'Address' }).fill('2 Longwood Drive');
  36 |   await page.getByRole('textbox', { name: 'Address' }).press('Tab');
  37 |   await page.getByRole('textbox', { name: 'City' }).fill('Andover');
  38 |   await page.getByRole('textbox', { name: 'City' }).press('Tab');
  39 |   await page.getByRole('combobox', { name: 'State' }).click();
  40 |   await page.getByText('Massachusetts').click();
  41 |   await page.getByRole('textbox', { name: 'ZIP Code' }).click();
  42 |   await page.getByRole('textbox', { name: 'ZIP Code' }).fill('01810');
  43 |   await page.getByRole('button', { name: 'Faster UPSDAP · Ground ~1 day $' }).click();
  44 |   await page.getByRole('button', { name: 'Proceed to Payment' }).click();
> 45 |   await page.locator('iframe[name="__privateStripeFrame37110"]').contentFrame().getByRole('textbox', { name: 'Card number' }).click();
     |                                                                                                                               ^ Error: locator.click: Test timeout of 30000ms exceeded.
  46 |   await page.locator('iframe[name="__privateStripeFrame37110"]').contentFrame().getByRole('textbox', { name: 'Card number' }).fill('4242 4242 4242 4242');
  47 |   await page.locator('iframe[name="__privateStripeFrame37110"]').contentFrame().getByRole('textbox', { name: 'Expiration date MM / YY' }).fill('09 / 26');
  48 |   await page.locator('iframe[name="__privateStripeFrame37110"]').contentFrame().getByRole('textbox', { name: 'Security code' }).fill('111');
  49 |   await page.locator('iframe[name="__privateStripeFrame37110"]').contentFrame().getByRole('textbox', { name: 'ZIP code' }).click();
  50 |   await page.locator('iframe[name="__privateStripeFrame37110"]').contentFrame().getByRole('textbox', { name: 'ZIP code' }).fill('01810');
  51 |   await page.getByRole('button', { name: 'Complete Order' }).click();
  52 |   await page.getByRole('button', { name: 'View My Orders' }).click();
  53 | });
```