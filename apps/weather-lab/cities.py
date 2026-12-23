"""Verification sites. The forecast and reporting station use the same location."""
EAST, CENTRAL, MTN, WEST = ("America/" + zone for zone in ("New_York","Chicago","Denver","Los_Angeles"))
SITES = [
    ("BOS","Boston","MA","Logan",42.3606,-71.0096,EAST),
    ("ORH","Worcester","MA","Worcester Regional",42.2673,-71.8757,EAST),
    ("PVD","Providence","RI","T. F. Green",41.7239,-71.4282,EAST),
    ("BDL","Hartford","CT","Bradley",41.9389,-72.6832,EAST),
    ("JFK","New York","NY","Kennedy",40.6398,-73.7789,EAST),
    ("DCA","Washington","DC","Reagan National",38.8512,-77.0402,EAST),
    ("PHL","Philadelphia","PA","Philadelphia International",39.8721,-75.2411,EAST),
    ("ATL","Atlanta","GA","Hartsfield–Jackson",33.6407,-84.4277,EAST),
    ("MIA","Miami","FL","Miami International",25.7954,-80.2901,EAST),
    ("ORD","Chicago","IL","O’Hare",41.9742,-87.9073,CENTRAL),
    ("MCI","Kansas City","MO","Kansas City International",39.2972,-94.7306,CENTRAL),
    ("MSP","Minneapolis","MN","Minneapolis–St. Paul",44.8831,-93.2289,CENTRAL),
    ("DFW","Dallas","TX","Dallas Fort Worth",32.8968,-97.038,CENTRAL),
    ("DEN","Denver","CO","Denver International",39.8561,-104.6737,MTN),
    ("PHX","Phoenix","AZ","Sky Harbor",33.4353,-112.004,"America/Phoenix"),
    ("SEA","Seattle","WA","Sea-Tac",47.4502,-122.3088,WEST),
    ("SFO","San Francisco","CA","San Francisco International",37.6213,-122.379,WEST),
    ("LAX","Los Angeles","CA","Los Angeles International",33.9416,-118.4085,WEST),
    ("PDX","Portland","OR","Portland International",45.5898,-122.5951,WEST),
]
CITIES = [dict(id=code, name=name, state=state, airport=airport, lat=lat, lon=lon,
               tz=zone, station="K"+code) for code,name,state,airport,lat,lon,zone in SITES]
