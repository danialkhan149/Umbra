"""Independent posterior from the exported local readings, without the API."""
import json, math, sys
bundle = json.load(open(sys.argv[1]))
world = bundle['state']['world']
stations = {s['id']:s for s in world['stations']}
effective = {}
for event in bundle['events']:
    cmd = event['command']
    if cmd['action']=='report':
        effective[cmd['station']] = cmd
    weights = {}
    for h in world['hypotheses']:
        value = math.log(h['weight'])
        for name, obs in effective.items():
            if obs['kind']=='CLOUD':
                continue
            s = stations[name]
            delta = h['radius']**2 - (s['y']-h['centre'])**2
            if obs['kind']=='MISS':
                value += math.log(.98 if delta<=0 else .02)
            elif delta<=0:
                value += math.log(.02)
            else:
                edges = [s['x']-math.sqrt(delta),s['x']+math.sqrt(delta)]
                errors = [obs[k]-s['clock']-math.floor(1000*x/world['speed']+.5) for k,x in zip(['start','end'],edges)]
                value += math.log(.98)-sum((e/200)**2 for e in errors)/2
        weights[h['id']] = value
    scaled = {k:math.exp(v-max(weights.values())) for k,v in weights.items()}
    result = {k:v/sum(scaled.values()) for k,v in scaled.items()}
    for h in event['response']['posterior']:
        assert abs(result[h['id']]-h['p'])<1e-10
    print(event['version'],result)
