import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
import openpyxl, docx, os, zipfile, io
from docx.shared import Pt
D=HERE+'fixtures/'
# 1. Standard Excel with Level column, continuation rows, numbering
wb=openpyxl.Workbook(); ws=wb.active; ws.title='Logframe'
ws.append(['Project title: Witu Peace and Cohesion Project'])
ws.append([])
ws.append(['Level','Narrative summary','Indicators','Baseline','Target','Means of verification','Assumptions'])
rows=[
 ['Goal','Reduced inter-communal violence in Witu','Number of violent incidents per year\n% of residents who feel safe','42\n38%','10\n75%','Police records\nPerception survey','Security situation remains stable'],
 ['Outcome 1','Improved trust between farming and pastoralist communities','% of residents who trust members of other communities','30%','65%','Perception survey','Leaders support dialogue'],
 ['','','Number of joint community initiatives','0','12','Project records',''],
 ['Output 1.1','Dialogue forums held','Number of dialogue forums held','0','24','Forum reports','Communities attend'],
 ['Activities','1.1.1 Hold monthly dialogue forums\n1.1.2 Organise peace tournaments','','','','Activity reports',''],
 ['Output 1.2','Peace committee members trained in mediation','Number of members trained','0','60','Attendance registers',''],
 ['Activity 1.2.1','Train peace committees','','','','',''],
 ['Outcome 2','Strengthened local dispute resolution structures','% of disputes resolved by local structures','20%','60%','Committee records',''],
 ['Output 2.1','Early warning system set up','Number of functional early warning focal points','0','30','Monthly reports',''],
]
for r in rows: ws.append(r)
wb.save(D+'standard.xlsx')
# 2. EU style, no level column: level in narrative, section header rows, merged level column
wb=openpyxl.Workbook(); ws=wb.active; ws.title='Notes'; ws['A1']='Cover sheet'
ws2=wb.create_sheet('Logframe matrix')
ws2.append(['','Results chain','Indicators','Baselines (incl. reference year)','Targets (incl. reference year)','Sources of data','Assumptions'])
ws2.append(['Impact (Overall objective)','To contribute to food security in Turkana','Prevalence of moderate or severe food insecurity','45% (2025)','30% (2028)','FAO survey','Rains are normal'])
ws2.append(['Outcome(s) (Specific Objective(s))','SO1: Increased agricultural productivity of smallholder farmers','Average yield of maize per hectare','0.8 t (2025)','1.5 t (2028)','Crop assessments','Input prices stable'])
ws2.append(['Outputs','1.1 Farmers trained in climate-smart agriculture','Number of farmers trained','0','3,000','Training records','Farmers available'])
ws2.append(['','1.2 Irrigation schemes rehabilitated','Hectares under irrigation','50','400','Engineering reports',''])
ws2.merge_cells('A4:A5')
ws2.append(['Activities','1.1.1 Train lead farmers\n1.1.2 Run farmer field schools\n1.2.1 Rehabilitate canals','Means: staff, inputs','Costs: EUR 200,000','','',''])
wb.save(D+'eu.xlsx')
# 3. Two-level (long-term / short-term) Excel
wb=openpyxl.Workbook(); ws=wb.active
ws.append(['Level','Result statement','Indicator','Baseline','Milestone','Target','Source','Assumptions'])
for r in [['Goal','Children in Kilifi complete primary school','Primary completion rate','60%','70%','85%','EMIS',''],
 ['Long-term outcome 1','Improved learning outcomes','% of grade 3 pupils reading at grade level','25%','35%','50%','EGRA',''],
 ['Short-term outcome 1.1','Improved teaching practice','% of teachers using learner-centred methods','15%','30%','60%','Classroom observation',''],
 ['Output 1.1.1','Teachers trained','Number of teachers trained','0','150','300','Training records',''],
 ['Long-term outcome 2','Increased school retention of girls','Dropout rate among girls','12%','9%','5%','School records',''],
 ['Short-term outcome 2.1','Safe school environments','Number of schools with gender-separated latrines','10','25','40','School audit',''],
 ['Output 2.1.1','Latrines constructed','Number of latrine blocks built','0','15','30','Completion certificates',''],
 ['Activities 2.1.1','Construct latrine blocks\nForm school WASH clubs','','','','','','']]: ws.append(r)
wb.save(D+'two-level.xlsx')
# 4. Word table with vertical merges and list paragraphs, logframe split over two tables
d=docx.Document(); d.add_heading('Logical framework',1)
t=d.add_table(rows=1,cols=5); t.style='Table Grid'
h=t.rows[0].cells
for i,x in enumerate(['Hierarchy of objectives','Objectively verifiable indicators','Means of verification','Assumptions','Notes']): h[i].text=x
def add(vals):
    c=t.add_row().cells
    for i,v in enumerate(vals): c[i].text=v
    return c
add(['Goal: Improved nutrition status of children under five in Marsabit','Prevalence of stunting','DHS','No drought emergency',''])
add(['Purpose: Improved infant and young child feeding practices','% of children 6–23 months receiving minimum acceptable diet','SMART survey','Food prices stable',''])
a=add(['Result 1.1: Mothers counselled on infant feeding','Number of mothers counselled','Health facility registers','',''])
b=add(['','% of counselled mothers who practise exclusive breastfeeding','Follow-up survey','',''])
a.cells[0].merge(b.cells[0]) if hasattr(a,'cells') else None
d.add_paragraph('continued')
t2=d.add_table(rows=0,cols=5); t2.style='Table Grid'
c=t2.add_row().cells
c[0].text='Activities'
c[1].text=''
c[0].paragraphs[0].text='Activities:'
p=c[0].add_paragraph('Train community health volunteers', style='List Bullet')
p=c[0].add_paragraph('Hold cooking demonstrations', style='List Bullet')
c[2].text='Activity reports'
d.save(D+'purpose.docx')
# Fix vertical merge properly using python-docx merge
d=docx.Document(); t=d.add_table(rows=6,cols=4); t.style='Table Grid'
for i,x in enumerate(['Level','Narrative','Indicators','Means of verification']): t.cell(0,i).text=x
data=[['Goal','Reduced malaria deaths in Busia','Malaria mortality rate','HMIS'],
      ['Outcome','Increased use of bed nets','% of children sleeping under ITN','Survey'],
      ['Outputs','Bed nets distributed','Number of nets distributed','Distribution records'],
      ['','Health workers trained','Number of health workers trained','Training records'],
      ['Activities','Distribute nets\nTrain health workers','','Reports']]
for r,row in enumerate(data,1):
    for i,x in enumerate(row): t.cell(r,i).text=x
t.cell(3,0).merge(t.cell(4,0)); t.cell(3,0).text='Outputs'
d.save(D+'merged.docx')
# 5. US results framework
wb=openpyxl.Workbook(); ws=wb.active
ws.append(['Results level','Result statement','Performance indicator','Baseline','Target','Data source'])
for r in [['Goal','Resilient livelihoods in Isiolo','% of households with diversified income','20%','45%','Survey'],
 ['IR 1','Increased household income','Average annual household income (USD)','400','650','Survey'],
 ['Sub-IR 1.1','Improved access to markets','Number of producer groups selling to formal buyers','5','40','Market records'],
 ['Sub-IR 1.2','Increased savings','Number of VSLA members','0','2,500','VSLA records']]: ws.append(r)
wb.save(D+'us.xlsx')
# 6. No header -> should fail nicely
wb=openpyxl.Workbook(); ws=wb.active
for r in [['Shopping list'],['Milk','2'],['Bread','1']]: ws.append(r)
wb.save(D+'noheader.xlsx')
# 7. Header but no levels
wb=openpyxl.Workbook(); ws=wb.active
ws.append(['Narrative','Indicators']); ws.append(['Something','Some indicator']); wb.save(D+'nolevels.xlsx')
# 8. corrupt / fake
open(D+'fake.xlsx','wb').write(b'This is not an excel file at all'*10)
data=open(D+'standard.xlsx','rb').read(); open(D+'truncated.xlsx','wb').write(data[:len(data)//2])
open(D+'old.xls','wb').write(bytes([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1])+b'\0'*500)
open(D+'big.xlsx','wb').write(b'PK\x03\x04'+os.urandom(6*1024*1024))
# zip bomb: docx whose document.xml claims/unpacks huge
buf=io.BytesIO()
with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml','<Types/>'); z.writestr('word/document.xml','<a>'+' '*(40*1024*1024)+'</a>')
open(D+'bomb.docx','wb').write(buf.getvalue())
# pptx
buf=io.BytesIO()
with zipfile.ZipFile(buf,'w') as z: z.writestr('ppt/presentation.xml','<p/>')
open(D+'slides.docx','wb').write(buf.getvalue())
# Word doc with no table
d=docx.Document(); d.add_paragraph('Goal: something'); d.save(D+'notable.docx')
# Excel saved with .docx name
open(D+'misnamed.docx','wb').write(open(D+'standard.xlsx','rb').read())
for f in sorted(os.listdir(D)): print(f, os.path.getsize(D+f))
