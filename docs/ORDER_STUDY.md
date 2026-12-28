# Can Mohan add up?

In [Now you order](https://xibbax.github.io/GullyLingo/?at=order) you talk to Mohan in your own words. Sarvam 105B plays him. It has to understand the order, remember it over several turns, answer in one of ten languages and add up the bill. I wanted to know how often it gets that right before I let anybody pay.

## What I did

I wrote eight short conversations with 26 lines. People order, change their mind, cancel a tea, ask for a samosa and ask for the bill. Sarvam Translate put the lines into ten languages. I ran every conversation three times on 28 December 2026 with the same instructions the page uses.

The model writes down every cup on its own, with its size and its sugar. That gives two things to check: the cups, and the amount it says out loud. I judge it by the sentence the learner hears. A full chai costs ₹20, a cutting ₹10, and sugar is free.

| | |
| --- | ---: |
| Answers | 777 |
| The right cups on the counter | 762 |
| Sums it named | 385 |
| Wrong sums | 26 |
| Wrong sums when the cups had different sugar | 23 of 130 |
| Wrong sums when they all had the same sugar | 3 of 255 |

It keeps an order well. It adds one up less well, and one thing throws it off. Two cuttings are ₹20. Leave the sugar out of one and it sometimes says ₹30. Five cuttings are ₹50. Two of them without sugar and it says ₹40. The other three mistakes were in Tamil, where six teas came to forty rupees.

In four answers it wrote one amount in its notes and said another. For two teas in Marathi it wrote 20 and said forty.

I asked for the bill 239 times. Once, in Bengali, it only told me that a tea costs ten rupees.

## What the page does with it

The glasses on the counter are the order as the model understood it. The page adds them up itself and keeps quiet. You see his sum, you decide whether to pay, and only then does the pen come out. Nobody corrects the model behind your back.

An answer that isn't a proper order is asked for once more. After that the page says that Mohan didn't hear you. If the live service is resting, you get the answers Mohan gave when I recorded him. In Hindi and Punjabi he still asks for ₹10 too much.

## What it can't tell you

This is one model on one day, at a low temperature, with lines that I wrote and a machine translated. No native speaker has checked them. It shows where to look, not how often it would happen to people at a real stall.

[Every answer](order-study.json) · [The script](../server/order-study.mjs) · [The instructions](../src/stall-order.js)

Run it with your own key: `node server/order-study.mjs --run 3`
