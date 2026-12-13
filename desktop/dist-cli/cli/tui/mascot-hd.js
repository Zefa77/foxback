"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectFoxbackSprite = selectFoxbackSprite;
const zlib_1 = require("zlib");
const ENCODED_FOX_SPRITES = [
    {
        cols: 38,
        rows: 19,
        quadWidth: 76,
        quadHeight: 38,
        zlibBase64: 'eNrNWgl4VEW6vZ2lO/u+J92djZBOOgkJSUgIECCyiAqyKJsbfAiKS1AQFQYMSwghIWHJRkhCgLDvm4iIwkNHxZkRn0+f+9On4Ijj' +
            'jMoMAlnOO1W3u9MJQccHIvf7/q66t6tuVZ3697qKcmMuJ0eNLJePTFQ+W5mDXJOBd5r2Bhq1jYNGc0Pmo9G0z8n2zNlVmTUoukOb' +
            '3+tyclAHLx0ZreB4D2B/GnB4ODY9NQjGkNAObR3ZVtBvMV+xH44OHV9sjo1Uts7K5Zx6A0eHwtvFy9b297qsc1x0awRwJBPfFplx' +
            'bHp34PQtwNvD8cGKwZh6m0nROLpdwZed562x7L14LkhjKa31zsvU2O2B/dP7hiQoH1eNAt4dC5wYADSagc25cHRwuWnwWnxLCPBC' +
            'Jn5amQbeorufC75aGAO8yb398x3Ai/fjhcKRGJYZd8WiJc/9Gl5i+84yp3N1V0qmD1Jw4AHg+O3EibxeFYc4D3e8/XQCcGwEPFy8' +
            'bwK81LIwj3jtTgY2psPFQScx48wwKTMcWMvnL1JOX+oDvDYWF7ePw3MTsxUfX9+rKCEtGVDH0kJakoO2y6YZ3YKVwwWD+N4pwMkx' +
            'wK4M4PlUvPJYLMd3lvP4ocQEHLgFTo6evz9elqGXDgwmVonAvmyYAvw4Ty0UFxcLbloUjdADNZx3dSywNVPihlOP4tWlI7B3zmB8' +
            'UTsSzTvGcV0TqWvuA15+QC2PsTwxiSVp/z34ZsNYvF4yAmseGYBvtk4F3pspdRNq+N5KjlFvxtTeerlX5DqSE8fsCWzKxM2g7614' +
            'FQv+qiUeR/phWPdgubdubq4qbhIzBTn6YDQ3ZKGlJhHNFZTVWsrJgb7kh4HAdmLYlMr1pqj8WBtPSlLLNd3VUvy3lWvfm03Z788y' +
            'D62bh6K56Ta0bh+MH+vy4Kx42MZTHF3kPFDfi3yXK+o3DX+VDg4FVnFNR/oiPyfMNmc/N28sudOIb0upc9cJ/iJGxAs1ZrSxbKk0' +
            'oZnUUp2IVvksicSS9+2UIMtWQVUJaCGJPq2V5KnqOOLJPnXEcX02zq8bim2zByDRGGGbgxgLh2+Du4vPTYNX+RDitZQ883wWVo6M' +
            'kfKw76EoYBv11iGuZTN5pYZYVXGdkhJUsuJQbV9PbP9fkqlT3XTl/5XcqyryYSP34iB12JE8nJzTEwYvX1xaybG39RGyedPI4+aR' +
            'xKuS+BwkPjuJz7E8+hT0fQ7xfgf3dy+f7UsH9vB+L+VuD5/tSVXre7mevWmWMsnyLM2OeraT6GNP9v/J/ynLO8W7idsblMNXOY8T' +
            'tNF7cm4K/aWO7aCEebqjn8EXWTGBSNe7Qa9REOumQU5MCHqGuSOcchGpVZBl9EPvSD/kRAagN+u9jAFsH4CUUE8kh3ogNdyT5IsM' +
            'oz96RQUgk22yWRf92smfz1hGsiRlWSiTlGHwRxr7p0Z4ITnEC5lRPpg5KAx7piRK/S/m+zvCpfrVTroOel3QjPyHMWxoru0+/7Hp' +
            'mDZpvM1eqqWmQ592cup0r7E8sydnO3Lq9C7HLt7J/3VC/2t+V/4Sc/WgHQx0dcKA2GBUz56Mlm/fAvAZNs4YjqqHR6D17+9AXOVP' +
            'jgU1Lrzd3ODt4YZQFw0KHhqL917diwtn/wQ2xJdvH8c98T4omjwMsyfeAT+2d3FQ4MoxtDodyUWSTpY6ljq4urvBjfycRH4an9sT' +
            '+bm0B3/7L7T9+BG+//wU9lQWIMrLGVpnN8QF+8EWHNxQQVTlMDHEW+5vVpgXWr94WeJy7lQT7uQ6T+9aJu9bvzmFNMs+u7q4Q6PV' +
            'IdDHC1FOCj48sRnqdV7+njl9EtNDFRwqf0Lef/zWQdwS7Q8/rSM83FXMdPTrnLQqVt7UAyHuLhgU5QtcPIcXVs3HNANtIv4B2/XT' +
            'Z0j0VPnuv+dkYXafUNjnCm4MVorycKoPUBoPb52nxMLko0PJDPqhlz8Vk8TaaXmoeGQE/nXmDd5fRPEjo8GIBJ6CH9xcEOzlitwI' +
            'D5x7/2Xb0i6cPYXyoTE4/+Wp9vWyb+8IT3i6udvJqotNduPcHNnmrGx5evtynKiY2d718v9gQno0IjzVmONMIeOkkwOQFR5wQ3wL' +
            'NVzUKIW3ML5upP1eSZ96vh79DZ4d9MXEu0chJdpgp88exJNTJ9rpLye5ZoZTCBL/jx2KkwcaceH7T9B26YzgUnxPzF473IgFzzxu' +
            'wUeD6CB/lNxlwA9lCXgpPxq394hAgM4Nd40Yhca1Zfjw3eP46L1X8fLBLXju8WkIcW6fU57gwb20lXvp974yEGPSwiw2XnMdc0kO' +
            'XeyBg/Jolr+yfnQIDk0Iw5n8MGCJEedmGbDy1mAMifGAwUOB3t8TsfpwBPr62ebs7OIFR60vFI2PBQOtJXZRrkqOwl4MNOLTongZ' +
            'n0r/f32yGiuuy8TbzyZgei8P2a5z3yDqyty4UDTdT992B/vWJeLrxQn4z6IElN6dKPfeQfPbyKCau2o3yBqdp1I2IhYfPBoJLDYA' +
            'KxhblwhifQ39nx2McQ4ydjnAPd3PuGc3aRvr21huYey9kfUNLNcJ6ouLa3rju1VpOLssBZ8XJeHTwiT8s4rveJE5mReEH2bGVwvi' +
            'kBfrb8FZAx9nHT6aRz5/M4e+cj++hz7XevbZlKHGWMIX3Mv6AfZvSMO50izsmZ6MjKgw5Vr0vjXfJnSg1slBvigqyE9Zcl+24u/t' +
            'eUUOx9pG5+ysZBo9lbm5AcrphymjSxifrKDfupSYzQ1H27wwtBVRZsuNQEU040BSFeOAKkssUx+vxkmN9P3XE+ON9DU3mdV4YHsy' +
            'LpQk4ptCtqvj/01m1d/dmkV95CP559MC6qMj6fhyUQI+eVa8i+3WkKpNMpZAHZ9t4f0evm99Oo7OMGFkD3/FVadVfg1jaSz8IvC5' +
            'Wi9DQIiCr6g7j43C6WLKe3YUn2p/DnVFp3VVxqb5Kw3DQ/H1bGJWTN4rI1bLWS8lLTOipTwazatiGHPHMn7sxlhGUBypu4xrRHzT' +
            'Usk4kfHTF4tNKLo9hnkhI+5MDESW3g/xft6YTf05d7Aesb6eyI32oTyG4MMFxLMhUY27trG+j9huy8Bn88yY1ivo/8VMVpy6yjmZ' +
            'DSHK3X1ilXl3JSuVU9JwdA7lYBdzfduYKz02mvHFvTLPsm92X6THhHbKM3c9noerO0zMHc7p44e/TGHMVEDMyolhJTGsslAN+bEm' +
            'Bq0W/FqIXQtjwdaqeJXvtifJHGlrZYIar28VWFB/7RfxD3XSFtYPkQ7z+S6R4+hBXovF/MFhSqSPR5c58V+TC7VeadEhSuF4s/JJ' +
            'xTDK/t20GaTjzOMeH846c0qHqQ8aqAOYg2muy8KlWuqGDaTjjMk+ZG7uxDhMzu1ms5vWswadkz14jkg3BFnsoaP0x52ZZxkS6Y3l' +
            'A/zxp3uD0TKHclxMHCuI41pSA2W2kTK7jjJbR1pLqu9GeSJ+TZSxLYkq/4g4cStt3cYMNJek4sAEAyYm+Svujk5drv3fNYOyna2t' +
            'ozJnVKJyeetdjEWJz7FbqZeJwSaOuyNZzZHuEnPowX1mWd0DzdUiDyXml6LqzdpMNNzTjbGhPyVQI4Nupy72rA/9/QtNI4F37pf5' +
            'p4vzI7FzdBAmJ/rR3xZ+rqudb+EML60LBui9MTPdD/V3BOLEhEB89SjzkAXChpAPV0VJO/x5fjg2jgnFA8mMPQO94OvketWzmF/r' +
            'X9k3vy8nUsHO2+ivkX920J5Uc/2NxOIgeXh9T7ySH4snhoQrfeMCOI6TEh8cqOClPNU27eqP47NSMCIl6GfHC/LzoTwnKf/YTL/1' +
            'j8yPHhhC/dtD1cEbyBubTWpJucOSKPwwMwKv3xuG2uEheCiTsXqED3RaD7u40D5O1FrIWdpGc7DAXNchN65idC25A/Xa/yTx+Q/K' +
            '3ZZM5trMqu04lInza/riwf7GLvV4ijFQ+b5uMB4fGKJotS5Xk3Ll9oxIZcfT/XF+83jmmZk3fo18u6svWomT0OWojrfk/KjDq00q' +
            'ifFXUr5W0PaVUPaKhU01qnJJmyDrCyPx19lGvPFgOJro61UOD8ZL94Th78+wTRFpUypzGF4dzvWuKWSxAPbSLPo5b5CvantShxKr' +
            'eu71/l6YPUx/RS7LyaIPHToKsdLZWemdYFD2P8dzhsPj1Fz8Ucr1NvpatZTfKjXfp+ZRLVSd0IlMaj6/JkHmCi+vMuFfy+JwnmdK' +
            '5+dH4fxcIy4/S0zmkBYIfASWRimPbeLZQgO+fDbRFjtrrtM5171pDF5fGSKxErlekbsVOfOJGeEd5PxqYi6ea+30d/9EvfJ5PW3l' +
            'n6fIMypsUPn10upuuFxhkrlilRIlbqIU+WWJWZUFp+qETjjGq9itsfpOxHs1MSyLx0/Fcfjnolj8SAx/eNqI8wVRuFhE/X90CAYl' +
            'hXZpx67l+m5ekvRzW2uS5TqwOxX7p6XKfdE4/rLNsNeXz8+lX/7mRHk2hYoktKyiHRN5YOFnChsv7P521ney3E/deJC0O0n6RHLs' +
            'NWY1ly5xMtlhZ+dfVlmei2ciRhB2plbtI3l2Lcc70Qu195quO1Y+bq4Kiqk/GtPkeM30B7GvF8b0DP+3ZN6KlauO79k3AXidcrc6' +
            'Ca0i5lkRg7bVccyNx+O9uQlYd0935A+IxvDEYGRH+CKdedLRJi9smUTZWcfxn2dMsiFZnnepmJm7kFMLVsLvstVN8kwEgjaz/bF+' +
            'WHiHoQsNce2Xn6ebipeIT7m3zRUCryyMTAn7Rbzs9d/Zavpkb4zHpTLOt4Q+Z1k02gStiMV3S8148+lkvLcgBf+7vCfO8puT95f1' +
            'xe4nsjFlsJl87CvjlhHmYIzuzr6bzRaeMlv47Ur91ibPL9RzI4ndVnHeSn+1vjdyuqt7PTI5SNqa63198yzlYTl953pxdhUvzx52' +
            'TjLDquCvJo9WLEdl0gd5cxyayzjnpTxjLDWqvlCpiHOiJJ+hUpwlCr+Se1NHe7fepPrZx2kDXh+H3fmptnzBH2eYZT5FxDvWczVY' +
            '9aoVN6HLNrHcZ5bnJ+8XxCHeEGw7r353RhzeeSIF11Mere8ZEu+vCH5oWajnGV286vfsTMPUHMPP6ntr/7eLaSsODkTLPOaOljJu' +
            'LtZbbL5BYte2PAqtZZTN8ljJb20rGQuuYjzDsrmcbam38Zcx+Kr8VrlWf1e+Z2e2lEtpf6oTVbJi10BqSsPny5KxYEw0HNwCbb7X' +
            'H7ICaCv18ruC7uF+111/2c6exVlqmR4t9JNbarqr+3+oN4pHxcFeA1j9PUdNu+46t46+VGMyWp/zAwpFnivcgpsFM8lrIp6OlHKK' +
            '8hiV54gdaDPbVnVTcywnJ8Jd6yYx2zkhRtoClcfMEi9xHittY2NP+PoE2/KJE03+eH0yxyzrpuYeDibj5JPm3yQHr7F757w8vSJ9' +
            'Q/LHpVIhN8Tt+R64UNEDk3uHXFUXvDCHMWR9LJrncW8XhaokcCsKb+e3ZXbY2eHWSp5rLmVseDgD51YPtsikM5zIK1hPn7/epOJU' +
            'Y8FL5BbqMyw6zxFN4kyzzqiewzZQB9eJuHoAsqODr4uP+kv59sxIX+XjfOqcYpGnikBbIdfYGKvGQ9tzcPixJExK9VdCPEU8pn5r' +
            '4BVInBuy0TqfufqFxGmhBbNF1GWLQ9txs/GcRb8J3baWuO1IwAdF/SzffjjDXX5TQTM0jO0PpaOlQuh4czt/NaRDcfKTeB2ZbJD9' +
            'fyqlL1FOPlybRBnPgjXA19yAc2hx5XXzUd6ayvUUCV4gLTeqZ9NN3dT8QGEoLjwTijOzIvjZVjh+nMt1LwhB23zi8xxxKmC5gLQw' +
            'WCWJW4QFNwPayGsXCo3Yf78RgxP0dvlmnUUX6SRhNXmskbaQmLVVWvR8g+AvNReYFR2EiyXCByGWxSbJY/OHRP0mvkTXmHUcIcDT' +
            'XZnZN0g5OSkMF57imgUeheI7iFDVb1hO3iklT80P7poKQiSOWBjSzm9LVFm9uEiPT5/S44uZYSrfMZb56zwjakaH85zHS+LxTC7f' +
            'v5N+IW0DhK8jaG0CLqw24+jjsfB1U7+12Tre4hcvjpXnUV8vTke/2AC785cb801gR4HVKkZ/T+UOk6+y7NYQHJ6sx1vT9fhoRgT+' +
            'NjsCPzG3fPEP4bg8L5y6jDQ/Ai3zaT8KWBbopf1tWRih0iLy2BIhl+TZldEqreJaK+JUX6oiG9Z8LCppCyoobyvJY6upx1abVX9x' +
            'F3nvwFA4OKl6AcuZF+QZBQotfm19X7jzm8Lr9T3E/wEiiMvV'
    },
    {
        cols: 32,
        rows: 16,
        quadWidth: 64,
        quadHeight: 32,
        zlibBase64: 'eNrFWQlclGUefodhmBkYZQZ0GBgYYIYBBobbAwwDCzUVD9TIMtPatDyy1XZbNa8UQTRFTpE8UCzBVMgr08zUdjtsf7tde/Tbbl3b' +
            'bbdjt1qV49nn+74BwaPcMPf7/R6+g/d7v/f//O93hLj+h0rVfqURrTXZWJ7vhM7Xv8sYby+VUBOq6/xdb/UlM6p0oijfJYy+vp4x' +
            'KvFTHxc/4SWwow9wIAk4nosvto7C6PRI+fmlXHh1Y13Su9IcnY84h03sWzIYODwIODkIjt4B8nO1108vf+dPYHMqsCUJA4KN+Nfa' +
            'WOC9ocBzo7Dt4UFwR9m6vscXJf0pfFzkUXUJt+r2cepLeVOJKcPixYdVucA7xN4B+PXcaHIwBLaA/4f8KoHyRGBfP1DLkOi4O7U3' +
            '8HRf4A+3Aa9PwFfbx+OXYxOESu37o79n0OvEiskDBA7cB5y6nfP2w2crHPL3RsUEAL8dgbDAwBsuv5fwESh2Ai9kIDO8F9ejIXxk' +
            'PD40BKiKAZ5JAV4aCZz4GQ4sGYEFd6aIXY9m441Vw/F+1Wj8fdvtOLNpPM5uvh1/r8vH+xvG4njhcGx8KAszRyWJo6vygVcfBI7S' +
            'rrZyvk2xWJkXwW9oZfkLcsM4/0Beqy+zzZ9afo3QCiyLAo5lYmJaiEd+nbwuCUOcFrRuSsGFKnJUk0A7uQk4MgTYnwHsoY00pAE7' +
            'UjxIpt0Q9bxu4v+e49gXKPPhEcCuXJyvzeZ5MEa67R3zSyjLiwR+Mxg9dT1uuP591Dpx/jEHcCgDc7PC5PUYfHpi7bhwfFdGv9gS' +
            'B1S60FwVjwuVcThXHov/lMXy7MK5ynicl1DhUlDu6riWx8ljY3CuzI7mCiea15O/DYw1dVl4Z80QjE1XeJibaaY/jEBowI23f6NO' +
            'J7CS/B9Nw+mCJByYTj2fpG5PUX/HiP3MC3vcF9FIGRoTO50TO90TezrD3fV+t3QfDzzL80u0kbezyGF//LWI/zs+ED7emhtm/6oO' +
            '/fuIp0ZZsP9n4Tg4IxL7JwWg8d5I7L7PgZrRPVCda8CeeyPw7NQI7CUaeb37PjsaOKZhSgR2TgnHMzw3PuBA47RINE6NRNO0iCvj' +
            'gUh5zB6+u+OecOycHI4XH3HivQIX7aI/evr4yonkhsgv8yzleG0XX0zNHCTFIfnaGh6HDPle/EioOuEaxqv0uBH6vzi9hr6uR5I1' +
            'AIXTJ+DM758FPnkeVdNuw5HNhQD+gfrVs6Hn2nz9fKFnqhx7cypO7t2KM+8ewYWvTuPJedNwb2oYls+8C8FqRQ61rx4+Wi20Wh30' +
            'eh10Oi3UOh3INoIZbsekJ2Du0GR89ekpfP7+y3jjcB0Swy1QqbwQ0sv4k3Kg6jhrRFaESV5v5RzmJ+n49i0s6GNCy9lX5duah/Lg' +
            'w//7aDTw1uthonyL7xiKzsdTs0Zicd9A+brtm48w+eYkmDQCfn7MIRptRz41Gg3o21uPL//6B7zdVIN5KcYu84xLtMlr+aI4Azl2' +
            'E9prxuvu8/KU3uKdacy5a53o7SfbHMxaDRpqS4Fv3sYEpz8eyh0AXPgAJ3augVbigON89L4w0wYKZ43l/z6V133hgyNo++R4hxzf' +
            'fnIKatmevWREmY3QaHrI35h9dzvP7/I95Z1zn7+LiQMTPT7gzdzJ2LtvIKIC/a9LLOxcf7bP9fitVoESxvklrG8WWrFqsBmhWq9O' +
            'PtvJJ3VBV/XXhJgE3HPv/bj/wRkYPSwXtpBIuaaxB/RAYV44/lPFGP8yc8jhATg5LxFDo03oSS7S0gbi5kHDEGqO6JhL563FSw8z' +
            'Dzcy3zQxn2y/hXanE9er+fLy8uRVjxFYexnF0xOicH5BOLCRWBuK84/ZcHphFM6UpOFMWQbeWZ6C3zwai98u7oPXFqbhpV8m4+Ac' +
            'F5oedqNuahwqxgahMMeARZlazBugw+pRATi7WqqRKPPBBJTm2dA33Ig0WyDmDLKyjkzCV2VuPHWXGXsmmvD8zGC8+VgMPl/NfLg7' +
            'nXkxA39bk4z1k2IQHGiUq9NrdYH2/qq951B4U4lZw9xCzxx/eRTwFtFmPzG9f6A4MskCLCf3VXbWOhFAmY35iJxs47N69iY7iAbW' +
            'rQ3MU7uYv3dL+Zw62stab1+KgkOsa7YmoZW1DzayZqqNx7c1qTD6GGT9frCU79S68bcVfL8hUXl/J589w/v9lP8Ar7f0QdP0WGQ6' +
            'TKK9Fv5BmdXfR5C3wJuzWceMx9FFmRjeJ+J75tWKQQ6jKBpixp9mhdI3yEFxmMKFxEk1ualy4HyZg/VcFOs7J+u9aFyoiCVcrI/j' +
            'cLowFuXjojAnOxyT+1kx3t0LFfk2lLCWzE8yY0ZmEI7NJo91lLeecjeRsx1p+GBxPB5IN4trNfb2/rLzodfpRR779oK7+oi982/B' +
            '74qH4HQF6/Qdt1JnxIvj2IPcTd2NwdOzUzE+PVQYdFo5KFyFQhiI/NgANIy34LM5tN8i8lJJTmojFNuoY99QS2ymfWykXNuo+52U' +
            'axuxldhFnT5HGY/TH17szzNt/Aj7hScT8NYv7Hh0kFlYDH5dPqr27Llc7ej8P6PBIAruTBWfrGdOOjCa87PPeIUyv8r9hNfYaxwb' +
            'yCTG3qWadlodp/Qmx/vLtfZnFbcizsoYS+E1lxHAXDB3IGqnuHCrrYenL1bLeSzE0BNjnSYUZvXCvjuDcPrnjKHLyUkJ7aSaPrOF' +
            'tfQOcrKTnNQRVdE4u8iBk1NtqBgVhttk275cPsl3f8jXL8ruLRoe7seanX30Me4hNEp1eorsl989EYOjD9lRMDpU5KcECWxnHjtM' +
            'HezNxEdFiXhkiFV4q67sAxHBAaL0QY7fdwfjNvk8yOvdUm3K3mWpHa9MCUVRVm+MpPyRAUZ4e/t6emWNDBPzfarZH3lRJuQyhwfr' +
            '9R28XXEfzLOHci2H2kPOTc4QgT3D2VdSv9W0r+1SPMrAMzMTkGwLuCzOYdMQVE60IdJsumJ8GNE3QtTNzeYeB7k8cSftlHxuS0NL' +
            'hYOIQQv9GpuIrcQW7g3VUKeV1O8a6rnAhpb5ofhwthUnJltRNy4Ej91sRr47EFNSemH9aAv+PIP2URwPrUbxNY1a9T/n9Ha9J4WZ' +
            'BY6PYczsh9byONm/Pl2ZhN4G30vGK9zyzxXny0ywiYPL6CcHJJnzGLtzlP2e9W7GMidaJZmryet6CbzmfRvPrRLoR828v1DK3pb7' +
            'Jm3cw8EyxsaljAkFtP9iYjXxBLGcqLDj9Vkx3atpPe+1ldEem25izy3FzyR8VtIf17ZXqzxNjrCIDzeSv9cnU2bK/2SyLBs2xCkx' +
            '6+kEBVvclDWeuo9XuFh/KegT1S7lPUIa00x9nOPe4Xcro/HvAge+ljghl9ifg95G/y42/GOOnHB/gXr6fE0ymitph3vTkeUM8vSw' +
            'Xt/T4yrfrJ7aV+A12vcuxr91drSUUl+VMWgri8NHBbF4Y66D+5B2/G5+FJ8xlu9NVOqw+kS0Vbs99uCRvZ2HKq6jyuXhQ+IinmM9' +
            '46Q64VA6bokJ7Lbs0jGjX6DAFupkM2sMrhu7MmDu4SfLd7V80f58+6ws4I/3A6V8f1Uw2krslNGJj1e40XC/G+WT3CgY78b0wS5k' +
            'xETCoO0Jq16LbVPsOD7DqdiG5AsbEjrx0M6Fi/qPpU5cjBexSg6Ucl7tTfD3NSh60Ki7Xb/2DaP+q9yyvbVInDemYWScRalcruDn' +
            '7bI7Lb0FXp1InbvQVhxEv2TcWkPdr7WjtSRaiWfbXUot1kh/OEiu9uehdkZ6R23+ZTFr8nr6BP0Bsi1I63Bf5KGOaOT/nkvG6SIn' +
            'shOscs7MZu5895FkqacQ3VK/593Xp4bLefZcqaSTaHkvzeDj2zGmcz5p/62hYU4mZcpG80L2m8Wemm6VJz6tjUQbeWhZy1hfEkWf' +
            'UIBy8nOC8WH3WFn+vqHcDz+YodiAJLvnLPvFVjf+WZqE6skOmM0Wuf/xY75rHMc9vRf64550S5f1dG+vXiu++ZVd7lVQznXu4vef' +
            'ysCIBPPl1aynpjm1chi5YnxaYgJWMBcVWT0c2C7yIOUy8oASxvJ1UWiVOFhHjt+aiOQwpf97f2GCXF9IMVGSv5l7oZLN1E+L8eR4' +
            'HZak98LZuZx3M+3pYCq+XpuGdt2ortvvFTrxyjSus4w6Wsd1b3LIv129R1++e0Awv6Pv8t6YTIdALfP4YupwebCCzjxINiFxsdrD' +
            'Q4mnDzqUiI+Lszy1nwbRJn/2LKkem5fkj5f3PTfd45T5WcC8jwbyVuOJE9z7njc0otu6v9pvVsNi/MVfpNpCWnsF176D+jrE3/G2' +
            'puDN6SFYlWPC5CSjyIkNFs3FXM/SILQtpeyPE8skHtjzFQQrNf1KhYc2ctC6MgJ/XGDH9FuiOvX6PvK+wFGJd+7xtlTQniri5OvK' +
            'SYr8t7kof2MfxTdKiPI+uNK6r9/vlnKUEykhPcWG4Rac+TnlkOQroV6riEper5fqcj5fRFkXSwhSsIRYyvtlFoUHyR4KJXsIxZeL' +
            'bai/IxTrhpqwZ4IFNWMsyIkOlGX0UWkZ6xgjK6JZfzHWb3Th8yfisSg3HH4aAyw9fPHFUuYm1o3nlkTjyQmRCDP1uMK6u39cnvO8' +
            'hb9eL3LYw84f2Av7p1jx1sxQfDwnFF/Pt+L8whBcIJoXhaBlkRUtS4iloWh5PBStyzwoIF9FUs0m+RVteRNtqjZazjUb73DKX3nx' +
            'Aeq2jjZQ6pJrB2ykbTWRk8Zs+fer4J6+AhvY462QciHjU2UGVN66bnHwXwoWy+0='
    },
    {
        cols: 28,
        rows: 14,
        quadWidth: 56,
        quadHeight: 28,
        zlibBase64: 'eNq9WAlUVNcZvjPAgAPKvs+wzTAwMICyg7gkLBpxRcVoNCbRGKMmNlFjS1UE1CigCKiAoAYQxbiDkohZ1DSaxGrSJM3SNKaenKRN' +
            'mzbtSVMXlq/fezMgCJ4ct7xzvvO2++673/3+7V4h7s2hUHRdWYnrVSlYk62Ho6NTrzbWSoWwUiru6j9K/sjaqncfpkAPUT7dKO7n' +
            'cYOfQuDlGODIYOCVTHy/IwOZsX7SyHpz5RilsUqwsvCWnvWE9ExJKHq06cFUZD9oED/UjQXeeQCoH4obI7if/ITA3lh8uMIo/Q9f' +
            '5euBz8cAp6agbkkqBuu1d/UfW/Ugse7JkQJNWcClDFxYokP99CDg5Yz7yk/ZU7/tkUDNEJmfhFS9Gzq2hQMXRwBnxuPr6olYlBVH' +
            'EdVikMNAMSRYIzJiAsXk4cFiQmKwmJxiEJOGGURCmJ/wcvdgFyoRGxooWlan0iYmAe+mAScTkJepkfsvmqgF9qX8QvxUAiUG4HAi' +
            'bK0G8Z+23TwfHeIB7IoA9kcDp8cBx6cCr04A3qCNvflQD4y2nDPJg++PTATemwecfZQ8kvBlvqm7TwktC4xAbSJutqP7wU8pbAXW' +
            'BXPskj/YyP+P8nXF1kf88VEOn28Jx9UtRlwpCwG2GWV08P5qufQsyIxSM66W69ie9l0Rhms8X9kq2UU8/rUlBdVPxSLZ6Cf3vy3b' +
            'n3Pwy9ingw35ldAffpeIvbP1+K6Qel1IAt5PpmbxHIeJiLCA4z0aBTRb0CTdW3CkC2x32NL+EL89RDs/xvN77POTNHxTGEPescDu' +
            'BNwvbj3tQqmwEZvSPVE1RYuS8XaonuqC8ukBWB4r8Jtka5Rla1FJbJvK91M0KBrjhjXpTige54ZNvC+d5o+yaX7YamnTDd5XZPM5' +
            '35VOC0DRJF9sGO2I6oc98eYyHU4tDpf5WSnuHz+FTNKu2y+GpY/G+PET5evMSVOxYPGiXn7TDaVTty33j1u9k/xb1eNevhbKe8zx' +
            'RnfmWLJq9igA3+A/5+txesMc4L+XcO3yGcxNHQwV3w9wUMPfTuBvH7ai62jd/GvkpwbifGsjkv1cYMV2tvYDYK+2w4ABdlDxbG+n' +
            'gqdSoHDJPCyM9kbHt+csX3+HQGcHmDTOGOrvYtbxHpHssktHGxtxZra/zC8+ajD+/MEJXPvyNZwuXIDLvz+O9r+cwrKpD8KW7+0G' +
            '2sOd4zy4cVk3vz/uXYsL1Uu772emJdyki0K+/uC1Bvl9y4rs7rYft+6U36UEuDIePwhHaxtxNzrKdYVCYeZGqG2YE/IYD3f64e3Z' +
            'XhhoGZc+MgnBBnMsNxijkT1tRh8bC/Lwwdr8XBxtPojW106gsbEWOSty4eERhAFKa6wcw9xWGYHPC0zIinLFuIyHkLM6H1UVFVi3' +
            'fiOGxiV293VyEWPtuwmMR8Ph6zLwtoON4qb4dKOmshJJekdRxziAdYzVNXr883lf1I6yQ8U0LeoWRmHNWC8sH+mM9VODUZClx2/H' +
            'BuLZjEDMjHFBVqDAJJ0SmVr6rJsAS0mcfZ45tDkGlwsM2DhZg/VZWry6MBhfF2ixNMkGT0Yq8aso+sJINRrm6NG5nTVhUwIurzUh' +
            'b7JBONrb/Sw/uZZVmtFT66w4f6FSqfqwD3R3EIuTXMXFed5ACeeynvmtnuc9zGNN1PdYGOM8nx1ljD/KGH+MYzoWx1zJOW9mzm8a' +
            'Yn62i7VrLd/XhuGb0kjYCHtZn0/z2ccO5oxavj9GNBOtzCtv8ZvXY/Hj5lgsyZDqP1txq1yv+FnfZP31xpOss7JxdHkK0mMC+m2j' +
            'sLYTow1OojLTE1887YO2ZT7AJupbFUA7Zn6sIap06CzX41p5MHN+iJz3O7YacWFZCIon6bA8zQ/PjdDgpUcDsP2RAOSM8kNVdiC/' +
            'I/fDxEHOR3UUTswPxIgAx1vWw9163cTLQa0WM4YHiYZnk/DxxlG43sCa6jBrpr2sI/eN5Nzx/txkzvtDOLsmGQk6VzO3vkmI828N' +
            'X7sBmBnmip1jPfD5U17AWg19i3zrqO9e6txIm9xHjQ5R4yPU+gB1foW6vs38/R41Pp0InCBKwrBvuhaZIc591iVWSkW/3Hpq9lia' +
            'Tlzaxpq/hTibAZzn+uPcUMYm9r2Lc1ZFm6gnDg2W0V4di91PhyPEd1Cffv3dnfCHEtaSe0ah6XEtHjcNhMFRDZVSDSVzpaedGole' +
            'Dpgb5YKSNDc0zXDHR+T+40pyfzEAl5Zo0TDZBwvi3DFB7wRfB/t+dLHwulU8tBA2eruJf9ewNj/D8TTRL16lXddEoGaGFqkGZzHI' +
            '1uxz2MM2++JQM0uPSF/nPv35eniIZyaEi0/LqfWpafQT6l0r1dXU4xB1qQ8FCnX46zNanJzlg7JRnpgzxBUpfk7QuTjBTW0PO6Ud' +
            'bAknlT0SvdV4KtYNvfW4tVb96ZYR4StwhnX6AYkT7aPBhGWZfvJ6/OZjRIhbn2emQB+xY2Ey/rd7PH2dNvs61wT7WW9WhKN9Syg6' +
            'WUe3bwsj6GOV5LjDaEYV7bGUtrmRflVMFNJe1/ijc6UW13Lor3l+wPZA/JQrrSeVcqy73bRmTQ44nE77J7cK+u2BZIR6OffZV1D2' +
            'M1nDwjTiT9u5Jjs7Xc6t2EOb3UWdXuLY63iui5DjQRvXf+1byavCKK8HJHRWGokwdPC6jbHl2uZQXCkKwRWuP64W6NC+mlzXknPz' +
            'cIRrXMSd1iW5Iz0FmpMZv6T4HcX6VmeucayVffQ335sf7l+aQl5TOC+MAWUGGdc2G/FVQSguLNXjXda9l3OpTR37PU5/3R9JPiZZ' +
            '0y6OMl9pnSSdJV2rwtkmnPPB673E6QTMT/Xu5Ue3ezRmecvaXZX6PBqD7Bgf+blNf8W4Zf7O5NFH33+YNqVFe6EvOkt1+KEoHK3P' +
            'mFA3z4TyWSY8N8aIYeFB8HIYiCcS3XDwCcbJWnKrlGAyn7u0JMc22jG2ErvJ9Tjf705EpL9HV9a64xryiRgWDTtD0F4eKsfkw6wH' +
            '+ourXddJwd4C79DH1vugs5A+Uhxg9h8pp1dyDVvLfhqlWELNWh7Alb2ZGGHwkXP0Jysk+4+gH1o4VkWY9dwlzW2EvD68tD4Ew0ze' +
            'ct2ZzXzy2QuDpfrzzupJhXlP75P5jMdb/dBZwTE2RSNvnP9Ne3usCqzNP2hcynh4MB5tK5zJkfw2MAYU+cs8O8mzfSN9p0SCnmAe' +
            '30Uen86G1t0T9la21CbRoh1tUeJZbcIPm8MZzwLg4+VJLmqkaQbh43kc06kEpEW43rHv9dw3+WIhdaikDjXUoCUW51cZueZw6vNN' +
            '/iNDBGoNaFvlzljHumSd7w2ehRausp7ktpnzVU28Mx7xOi9Zw7cWBMlrcSnetEkxh3rumWuQ381nnkAxv28g75Px+EdxPO520+GG' +
            '21qLlSPdBaTcWs5xHuK4WqLxfXk0Csd6Y7jWXqiYTD09GI/KItCZ64HOPPpuPlFArPPpwZMxXrLb0kB8WxSJRL2mu853VKm5n8eY' +
            'tCMc17kfg4MRrJHN/F6fy29bY9FWTN4vJyDd6GWOBXe5nusdmlRiUYKLuDiHuqzheGv4zwbOaQXHX0LuucQKXueyxlrlaT6v5jmf' +
            'KPAy6/ki22zQ4vwCPyxO9saUUDVmRrvA1WGQzKNyCvs8wH2j0hA5l3xREIaYAE9YW6lRwz0KVDHGlIQiJ10jrG1sxL3YG1NY/Kzn' +
            'HrFUiyf7OIjn4l1wZJYXPntWg7+/oMFPOT64To5tK33QTnSs8kXHaiJPg458ngt4XksOL0pjpT3ups3XM4c0xGC43kXuGy+xRuK+' +
            'WWcZueykj76SgIvLo2R7PDeftlMq5VDWg5viuIehsuyB3B6p/wNwPH2V'
    },
    {
        cols: 22,
        rows: 11,
        quadWidth: 44,
        quadHeight: 22,
        zlibBase64: 'eNqtV3tQVNcdPruAlF12l4UVdllYdllw2YVFEHkWGSQI1KlKjCRWauO01jSWGsc0NvGRGAWDID4IAhqqCAZRBBGjqSY6MZ0abTtm' +
            'mjptJ50a22Sm/zQziUGt8vj63XsXAhIbX2fmt+fec8495/s9zvf7rRAP1vzVKrmvnm8Xl+tSUZZrn7jGTyVUKkmEUPNHrR4v8pxQ' +
            '5qS1Y1uayyyOLk+EEMq4SiUeqo3g3TEvEjiZhUvrpwFvPYaWimkiYnL4A+7qJxYVOMXtA7OA3jygbybx+j9avLPNwOF07itQ4tID' +
            'R3nOn0txpaEQPyhwcXiSdJpQT9KIEGOYMBpNsuhDwjgeKO+h0ehFVblXoG8ucGUOepfGQCfUwJt5kHR4lHirC8OBd3MREBAkY5Zk' +
            'WUYYbUN7ny0CDs3FcBv7YyXAie/RF2OkuwRftBTz+yXAhSeJLw0ug1beI0ynBXpyMXLeQ8Idxbu9cDJwMQ+xk03wmEPwzi+duL7L' +
            'A+xPBFoSgA72R7zsk4B2aZxjrZQ2aY7vh33jrcnAwXRc3pqNnxTYkWyhr44/9gjtq/Qbs2jL/cn4oMIG7CGGAy70V5kxvIvPlIHX' +
            'E3Bt6xR8UROH6ztcGGoitt0pQJNXnkeDiyKtZb9b+t5NO3twq5F6tKVjxLgPa19ZX7Wsu+y/gqwMhOtCJHugbP48X2yoR2OEGt7x' +
            '7kcJGCOqMXPKc0SQ/8jzQ9tXaZNgDTXg+mfnMfiXHvytZxuAz1G5bM7o2fVrnoXShvB8ug2nO+vxZHGBbz7Qh1WAcLD6mcX41SzG' +
            'xcBV+YuS3GzE6QJgNwTLp6nvA7PMmRKH+r5Zm2PApysssv5zFy7EW4f34KWnF6C9uRZVLywbxZsSY8W/rnwkn3+5+3WMtOAAvTyf' +
            'OSUUZp0KyfEJ8vjf3+uS+/fP9Mnza4qjgLdnwKQJuiefq3w8/zVFqmSe3L+A+9TGAWutWBkvkBfpzzsSBGugQH7qFDgjjIgMM4Hs' +
            'CbIWct0O/GhBKee8yHSG45XSaFxeH4fPt3vw140e7P2hHeXZVjxekI1ZCRZY+M3STCPjOY28koPVRfa7YFRyjd8dxk+MNomRuzrS' +
            'vhsbIs4vJf828660UXrIBe+Sx3r53JdKLqZ0T+e9pzS6cavagpt1Meivdft4YSrCg4JlO37Z4MGQxCuNMUAnbf27DOBSLoab01GW' +
            'Yp5AarLVvilA1Bqh1WjFtdYy4L2FaFuRg/R4y51xLHJidGJDjhGdJcH4tII67OS5bQ6e7SS2ePIwMXQSz6Ek/HOzB/sWO9FU7sDZ' +
            'FU6cXRWH08/RVy3U4RR1+3UyTi+3I89uuPtdH22B4unCWHFmfRb5bzbwx1LgT5RuvndRLpHnPy7FbeaApKiJ+xWnxyLDEgKXNhBF' +
            'kVqsZu7oeCICH1ZY8dWr5LyddvqYOhynD064FW5+IxHXapKwv9yKGTb9RJONATgWa3WZR8gYPyKmi/no3+ZCy0Ir5nh04stt1Ptk' +
            'Bs6sdGK2WzduvwiTUWx4KkUMdHyffmS+OughB8fi7E9teC0vAotdYciP1CElVAOvKQhZEVoU2XXIj9Yjg88JBj0mVBJqxd93o4RP' +
            '6vKBc5QTXvzhxTg4TCHj5nNcYcKgCRx9t0WaRcuzmbjWSt1OzQFOz5Tzxq165oRG+r2dsXwoUcYu57OdtOkmO26sicHVn0fh/I8j' +
            'cZGCegd6eddkz/or9+bbuHZXGX10jucd8OLc8y7cmXf9x8R1gtUo/rGbPnifMfIb3okur4JnL6WL8ddN/tyXKGOWZLBJESWvUZrd' +
            'Sk7bwnhtZ1x35SAwUDPB7/+v/Xczz+nguT1pcJpClSgeSbg+7pXaitmsoS48xXvEc7fH4j9bEnDqFx7UL3LhhWInnsszo28Z79hu' +
            '2nUf92xiL+FscssyyPw7RJ6Qa4oz03Fz73QYgr9z37ngk1XU8yD36U3FvESldlX5fDPCGUadQeC35Iht0RiojmYfixtbXawNiIO5' +
            '/npjCn5fk4eyzHiZn27UuWUbDDURd3OSgvswcR5Lwr9ZTyzIjILeT4vKIotc09xPup0aHizQwJjoiJP52WUJnbCmclGKkPj09jpy' +
            'eA3veS35qo7f7HAosdnAb9+g3h/Px0yvHalm1lfvpLOO8WBYsjNjrfNncUh3mhGv12N5qlHWp6bUNq7e+9Y861tW6NALVBHDUdrl' +
            'ZAq6ltvgjv76zjkdVoGWeAy+wnq3ivfkNStjMFrBvtWOYdobzZQjOUiwmZUcUD2FNvViQMoDx6ZzTIupJg3XcPxt8k17Nr6ZU+8N' +
            'M2sPsW6GUdx4kViOEPcJ1n21UbiwxISWx5kDNhLbhggKn19lv4n9Zq6V4mOLDR+scmCmM2K0DvOEh/L+pSj1InFPi4tEWJAW/XVS' +
            'bktC95LYB67Hx//d8xeOYI2oSDWIk+Xh6H+JtcKmaNxcY8HgeguGJHk5EkMbrBjaSKmMwlCVDV+9LNmaPmp14+pat4zlw5WMk1ba' +
            't17KwWk4/owU32oxUEmO2OPBZ+umyv/RVPdY4/4PUGulRg=='
    },
    {
        cols: 18,
        rows: 9,
        quadWidth: 36,
        quadHeight: 18,
        zlibBase64: 'eNqlVntQlFUUvyyPhWUXENiFfbrAsrAI7C4L6wNBEXwxjaRmRRhqTGk2rYOAhKk8FOUhtFIoSiL5rsRnOpmaz0EzncYxM80/cJop' +
            'RrSXmc0I++t834Kshg3mnTlz97v3fPf+vt8553eWscEPD4EbP1c9r2bf2y3IHj30UQfa9nB3c5rAxXrXWO/7fc7FU8NZ08ww55Mb' +
            'e+rRh2djtgJ3G0zYNCsc+CwD2wqHM1lQ0KDO8BSK2HqblWHvOHTazbi5KgncuuBZ8EwPxa2qWO4c+HoKcaksBjg+Cecq07Eoy8DW' +
            'zzZjX9EIHCgcif3Fo9DypgX5zxlY2+JJwKlpwBYr/DzcEOjljRsVRh6Pu+D/42mdGgLsTaZzPDEmSop984mnT4cBn5uA9lTg9Gjg' +
            'ywTgqBk4YnL+PjmSMKeQjxWXlxsRq1VghkWBrnrrM/DjnIusQ9BZqsGeV2XAmjDcq1Xglxo9OlfocCk/CBdsYlwtVqOjTIeuaj26' +
            'Vupwe2UEb3eqI+FYF437qyNwZYkWR98Og+u3Pv3g3nNDXHQ03srNhCXOiJdmvMDHjrOwiBhYrWPgQdz1rXH+FJHe2bmmUYZj/Ng0' +
            'BIpFeJrbBZT4/dAFLCPMFyKJDH90fYufjjUD96/h47pi/g5vMqAT3Di/ZhE/F86b3YvBiS8vbw5+PPUJ7fzK7zMmRsMUFaQi7ycz' +
            '4ObE4f5YfU6P8WPYYMD2TAlMUiFSk+IhEXojPW3sw/vcmRDz38hDTWUF7A2NmPvyZOQmStBeEoXNs9RYOScdNRWlKFlogypYjnip' +
            'G3BuDL5ZEg/ue10Hd//jee7nK2GufglKP/ZzwVBgtQqoVwPb9MAGLbDDCLSacLsuGlcKhuBifiBOzvbC9RIFsN+CKTHB0AZJcGe1' +
            'Dj+UBODvVUPonSjgbDJhjUWIv7g3F3q16JF0EjCtPIiNi1eym42ZVBPTsdWWhIkJIQ8d3d2FbJRCyBaZRTicHYLflhK+DYRzl478' +
            'qf6PxJIl4s/6GLQX66iuI3GtXI97awj3QSvQFIfmHBU0AV7/ys6+kWFUsq9WjKLaJJ24SDgOZwB76Pks1enXGfi9OQURUomrurGl' +
            'OYmonapFllaM8QoxZoSLsdAaAPskGXbnhOJ6gRq3lmtxnjjdNUeFhWlSJhf7DJgjrnxcLBtOGMaTViTjw1wNdMEe/M6CdBWry1b3' +
            'x9TLhxVM0bOzlWmkzZOBQ4S3jbjYSZw06NFRqMXxHCWaMmQoHSHFvDh/5Ool2ET4svQBeFzPBirzM0WkWRdS0d1ooHwcWCg1oTJ2' +
            '2T4BODaRx4wDxPt2A+UA6WAr4VlLeFrIttDzVpo/or3maMBO8WuJIK6TYFFL+Ih4Ui97ktqI6H60WsjfCFuqyrnmJWACQb9oVs1M' +
            'ZDhN8dsShZ76KJzJNxCHepRn6VA/TYWOUsrpzbFwECbHOs4IC2fbCNshM7q3JmJ4RDAbrA5jOeX5USPaXg97yCf3DdwwaIIZTlA+' +
            'VcnQXaPBgzod/iJMaIrB3SYTDlCfoi/Ad+9GUs+IR/dawrBuGM9bR00UXktRwSz3R22mnK/nwahwUogvwwdUs6cTsNcWCSbo16bU' +
            'BA3javpBOfWsaqrvWg1QR77vUc+y03x1LN7JiqPeKCSOE4FGilVbPFKGqRAbKMbuV6juDibCliJjg+oLvdsyHx/2RQ71ox0U8/1m' +
            '3FgSgSKrBC+apAzVVMccnopQoFIOrFLBwXFVpcV2+s/BmBevhecWEMadxM3uOAg8/THXQue1U22/b8bAdfSknuCiiUzI8oz+7Bj1' +
            'SscyJd2vRvdiOXqWki2Tw1GmQE+FEo5KFe6Xa3BpgRr3qoZixQQ5An1FjM8Z0vCejSZkxipQkEx62GLEibl6rofxeP4L0j/QWyAF'
    },
];
const decodedCache = new Map();
/**
 * Picks the largest crisp quadrant-block Foxback sprite that fits within
 * `maxCols` x `maxRows` terminal cells.
 */
function selectFoxbackSprite(maxCols, maxRows) {
    for (let i = 0; i < ENCODED_FOX_SPRITES.length; i++) {
        const entry = ENCODED_FOX_SPRITES[i];
        if (entry.cols <= maxCols && entry.rows <= maxRows) {
            let cached = decodedCache.get(i);
            if (!cached) {
                const buf = (0, zlib_1.inflateSync)(Buffer.from(entry.zlibBase64, 'base64'));
                cached = {
                    cols: entry.cols,
                    rows: entry.rows,
                    quadWidth: entry.quadWidth,
                    quadHeight: entry.quadHeight,
                    data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
                };
                decodedCache.set(i, cached);
            }
            return cached;
        }
    }
    return null;
}
